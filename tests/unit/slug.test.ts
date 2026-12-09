
import { describe, expect, it } from 'vitest';
import { escapeRegExp, slugify } from '@ijb/shared';

describe('slugify', () => {
    it('turns an English name into a lowercase dash-separated slug', () => {
        expect(slugify('Nile Analytics')).toBe('nile-analytics');
    });

    it('removes accents', () => {
        expect(slugify('Café Résumé')).toBe('cafe-resume');
    });

    it('trims leading and trailing dashes and spaces', () => {
        expect(slugify('  --Hello World--  ')).toBe('hello-world');
    });

    it('cuts to maxLength without leaving a trailing dash', () => {
        expect(slugify('abc def ghi', 4)).toBe('abc');
    });

    it('drops Arabic letters by default (used for download file names)', () => {
        expect(slugify('شركة النيل')).toBe('');
    });

    it('keeps Arabic letters when keepArabic is true (company names)', () => {
        expect(slugify('شركة النيل', 60, { keepArabic: true })).toBe('شركة-النيل');
    });

    it('keeps English, Arabic and digits together when keepArabic is true', () => {
        expect(slugify('Nile شركة 2026', 60, { keepArabic: true })).toBe('nile-شركة-2026');
    });
});

describe('escapeRegExp', () => {
    it('escapes characters that have a special meaning in a RegExp', () => {
        expect(escapeRegExp('a.b*c?(d)')).toBe('a\\.b\\*c\\?\\(d\\)');
    });

    it('makes a search term match literally', () => {
        expect(new RegExp(escapeRegExp('C++ (Junior)')).test('C++ (Junior) Intern')).toBe(true);
    });
});
