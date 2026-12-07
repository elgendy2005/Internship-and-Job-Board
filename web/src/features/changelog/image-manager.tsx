'use client';

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IMAGE_TYPES, type ImageType } from '@ijb/shared';
import type { ChangelogImageView } from '@ijb/shared';
import { GripVertical, ImagePlus, Loader2, Save, Trash2, UploadCloud } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { removeImageAction, reorderImagesAction, updateImageAction, uploadImagesAction } from './actions';

const ACCEPT = ['image/png', 'image/jpeg', 'image/webp'];
const MAX = 8 * 1024 * 1024;

export function imageSrc(img: Pick<ChangelogImageView, 'key' | 'origin'>, changelogUrl: string) {
  return img.origin === 'public' ? `${changelogUrl}/${img.key}` : `/api/owner/journey/media/${img.key}`;
}

/** Drag-and-drop upload, reorder, caption/type/pair editing and deletion of entry screenshots. */
export function ImageManager({ entryId, images, changelogUrl }: { entryId: string; images: ChangelogImageView[]; changelogUrl: string }) {
  const router = useRouter();
  const [items, setItems] = useState(images);
  const [dirtyOrder, setDirtyOrder] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [queue, setQueue] = useState<File[]>([]);
  const [type, setType] = useState<ImageType>('after');
  const [caption, setCaption] = useState('');
  const [pairId, setPairId] = useState('');
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  // Keep local order in sync when the server sends a new list.
  const serverKey = images.map((i) => `${i.id}:${i.order}:${i.caption}:${i.type}:${i.pairId}`).join('|');
  const [lastKey, setLastKey] = useState(serverKey);
  if (serverKey !== lastKey) {
    setLastKey(serverKey);
    setItems(images);
    setDirtyOrder(false);
  }

  function addFiles(list: FileList | File[]) {
    const accepted: File[] = [];
    for (const f of Array.from(list)) {
      if (!ACCEPT.includes(f.type)) toast.error(`${f.name}: only PNG, JPEG or WebP`);
      else if (f.size > MAX) toast.error(`${f.name}: larger than 8 MB`);
      else accepted.push(f);
    }
    setQueue((q) => [...q, ...accepted].slice(0, 20));
  }

  function upload() {
    if (!queue.length) return;
    start(async () => {
      const fd = new FormData();
      for (const f of queue) fd.append('files', f);
      fd.set('type', type);
      fd.set('caption', caption);
      fd.set('pairId', pairId);
      const r = await uploadImagesAction(entryId, fd);
      if (r.ok) {
        toast.success(r.message);
        setQueue([]);
        setCaption('');
        router.refresh();
      } else toast.error(r.error);
    });
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setItems((prev) => arrayMove(prev, prev.findIndex((i) => i.id === active.id), prev.findIndex((i) => i.id === over.id)));
    setDirtyOrder(true);
  }

  return (
    <div className="flex flex-col gap-6" data-testid="image-manager">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          addFiles(e.dataTransfer.files);
        }}
        className={cn('flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors', dragOver ? 'border-primary bg-accent/50' : 'bg-secondary/30')}
      >
        <UploadCloud className="size-7 text-muted-foreground" />
        <p className="text-sm font-medium">Drop screenshots here</p>
        <p className="text-xs text-muted-foreground">PNG, JPEG or WebP · up to 8 MB each · metadata is stripped on upload</p>
        <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
          <ImagePlus /> Choose files
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT.join(',')}
          multiple
          className="sr-only"
          aria-label="Choose screenshot files"
          data-testid="image-input"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {queue.length ? (
        <div className="flex flex-col gap-3 rounded-xl border p-4">
          <p className="text-sm font-medium">
            {queue.length} file{queue.length === 1 ? '' : 's'} ready: {queue.map((f) => f.name).join(', ')}
          </p>
          <div className="grid gap-3 sm:grid-cols-[160px_1fr_160px]">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="upload-type">Image type</Label>
              <NativeSelect id="upload-type" value={type} onChange={(e) => setType(e.target.value as ImageType)}>
                {IMAGE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="upload-caption">Caption</Label>
              <Input id="upload-caption" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Defaults to the file name" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="upload-pair">Before/after pair id</Label>
              <Input id="upload-pair" value={pairId} onChange={(e) => setPairId(e.target.value.toLowerCase())} placeholder="e.g. review" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setQueue([])}>
              Clear
            </Button>
            <Button type="button" onClick={upload} disabled={pending} data-testid="upload-images">
              {pending ? <Loader2 className="animate-spin" /> : <UploadCloud />} Upload
            </Button>
          </div>
        </div>
      ) : null}

      {items.length ? (
        <>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Drag to reorder. Images with the same pair id and types before/after become a comparison slider.</p>
            {dirtyOrder ? (
              <Button
                size="sm"
                onClick={() =>
                  start(async () => {
                    const r = await reorderImagesAction(entryId, items.map((i) => i.id));
                    if (r.ok) toast.success(r.message);
                    else toast.error(r.error);
                    router.refresh();
                  })
                }
              >
                <Save /> Save order
              </Button>
            ) : null}
          </div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={items.map((i) => i.id)} strategy={rectSortingStrategy}>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((img) => (
                  <SortableImage key={img.id} entryId={entryId} img={img} src={imageSrc(img, changelogUrl)} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No screenshots yet.</p>
      )}
    </div>
  );
}

function SortableImage({ entryId, img, src }: { entryId: string; img: ChangelogImageView; src: string }) {
  const router = useRouter();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: img.id });
  const [meta, setMeta] = useState({ type: img.type, caption: img.caption, alt: img.alt, pairId: img.pairId ?? '', downloadName: img.downloadName });
  const [pending, start] = useTransition();
  const changed = meta.type !== img.type || meta.caption !== img.caption || meta.alt !== img.alt || meta.pairId !== (img.pairId ?? '') || meta.downloadName !== img.downloadName;
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn('flex flex-col overflow-hidden rounded-xl border bg-card', isDragging && 'z-10 shadow-xl')}>
      <div className="relative aspect-[16/10] bg-secondary">
        {/* eslint-disable-next-line @next/next/no-img-element -- owner preview of uploaded binaries */}
        <img src={src} alt={img.alt} className="size-full object-cover object-top" loading="lazy" />
        <button type="button" className="absolute start-2 top-2 rounded-md bg-card/90 p-1.5 shadow cursor-grab active:cursor-grabbing" aria-label="Drag to reorder" {...attributes} {...listeners}>
          <GripVertical className="size-4" />
        </button>
        <span className="absolute end-2 top-2 rounded-md bg-foreground/80 px-2 py-0.5 font-mono text-[11px] text-background">
          {img.width}×{img.height}
        </span>
      </div>
      <div className="flex flex-col gap-2 p-3">
        <div className="grid grid-cols-2 gap-2">
          <NativeSelect aria-label="Image type" value={meta.type} onChange={(e) => setMeta({ ...meta, type: e.target.value as ImageType })}>
            {IMAGE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </NativeSelect>
          <Input aria-label="Pair id" placeholder="pair id" value={meta.pairId} onChange={(e) => setMeta({ ...meta, pairId: e.target.value.toLowerCase() })} />
        </div>
        <Input aria-label="Caption" placeholder="Caption" value={meta.caption} onChange={(e) => setMeta({ ...meta, caption: e.target.value })} />
        <Input aria-label="Alt text" placeholder="Alt text (accessibility)" value={meta.alt} onChange={(e) => setMeta({ ...meta, alt: e.target.value })} />
        <Input aria-label="Download file name" className="font-mono text-xs" value={meta.downloadName} onChange={(e) => setMeta({ ...meta, downloadName: e.target.value })} />
        <div className="flex justify-between gap-2">
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                <Trash2 /> Remove
              </Button>
            }
            title="Remove this screenshot?"
            description="The file is deleted from storage. This cannot be undone."
            destructive
            confirmLabel="Remove"
            onConfirm={async () => {
              const r = await removeImageAction(entryId, img.id);
              if (r.ok) toast.success(r.message);
              else toast.error(r.error);
              router.refresh();
            }}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!changed || pending}
            onClick={() =>
              start(async () => {
                const r = await updateImageAction(entryId, img.id, meta);
                if (r.ok) toast.success(r.message);
                else toast.error(r.error);
                router.refresh();
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : <Save />} Save
          </Button>
        </div>
      </div>
    </li>
  );
}
