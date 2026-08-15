#include "render.h"

#include "common.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define STB_IMAGE_WRITE_IMPLEMENTATION
#include "stb_image_write.h"
#include "stb_truetype.h"

Surface *surface_new(int w, int h) {
    Surface *s = xmalloc(sizeof(Surface));
    s->w = w;
    s->h = h;
    s->px = xmalloc((size_t)w * (size_t)h);
    surface_clear(s);
    return s;
}

void surface_free(Surface *s) {
    if (!s) return;
    free(s->px);
    free(s);
}

int surface_w(const Surface *s) { return s->w; }
int surface_h(const Surface *s) { return s->h; }

void surface_clear(Surface *s) {
    memset(s->px, 255, (size_t)s->w * (size_t)s->h);
}

void surface_ink_at(Surface *s, int x, int y, unsigned char cov) {
    unsigned char v;
    if (x < 0 || x >= s->w || y < 0 || y >= s->h) return;
    v = (unsigned char)(255 - cov);
    if (v < s->px[(size_t)y * (size_t)s->w + (size_t)x])
        s->px[(size_t)y * (size_t)s->w + (size_t)x] = v;
}

void surface_fill_rect(Surface *s, int x, int y, int w, int h) {
    int i, j;
    if (w < 1 || h < 1) return;
    for (j = y; j < y + h; j++) {
        if (j < 0 || j >= s->h) continue;
        for (i = x; i < x + w; i++) {
            if (i < 0 || i >= s->w) continue;
            s->px[(size_t)j * (size_t)s->w + (size_t)i] = 0;
        }
    }
}

void surface_threshold(Surface *s) {
    size_t i, n = (size_t)s->w * (size_t)s->h;
    for (i = 0; i < n; i++) s->px[i] = s->px[i] < 128 ? 0 : 255;
}

static void write_png_to_file(void *ctx, void *data, int size) {
    FILE *f = ctx;
    fwrite(data, 1, (size_t)size, f);
}

int surface_write_png(const Surface *s, const char *path) {
    FILE *f = fopen(path, "wb");
    int r;
    if (!f) return -1;
    r = stbi_write_png_to_func(write_png_to_file, f, s->w, s->h, 1, s->px,
                               s->w);
    fclose(f);
    return r ? 0 : -1;
}

typedef struct {
    unsigned char *data;
    int len;
    int cap;
} MemSink;

static void write_png_to_mem(void *ctx, void *data, int size) {
    MemSink *ms = ctx;
    if (ms->len + size > ms->cap) {
        ms->cap = (ms->len + size) * 2;
        ms->data = realloc(ms->data, (size_t)ms->cap);
    }
    memcpy(ms->data + ms->len, data, (size_t)size);
    ms->len += size;
}

unsigned char *surface_png_mem(const Surface *s, int *out_len) {
    MemSink ms = {0, 0, 0};
    int r = stbi_write_png_to_func(write_png_to_mem, &ms, s->w, s->h, 1, s->px,
                                   s->w);
    if (!r || ms.len == 0) {
        free(ms.data);
        return NULL;
    }
    if (out_len) *out_len = ms.len;
    return ms.data;
}

typedef struct {
    unsigned int cp;
    FontFace *face;
    int fake_bold;
    int underline;
    float adv;
    float lsb;
} Ch;

static int utf8_next(const char **pp) {
    const unsigned char *p = (const unsigned char *)*pp;
    unsigned int cp = *p;
    if (cp < 0x80) {
        (*pp)++;
        return (int)cp;
    }
    if (cp >= 0xF0 && cp <= 0xF7) {
        cp = ((cp & 0x07) << 18) | ((p[1] & 0x3F) << 12) | ((p[2] & 0x3F) << 6) |
             (p[3] & 0x3F);
        *pp += 4;
    } else if (cp >= 0xE0 && cp <= 0xEF) {
        cp = ((cp & 0x0F) << 12) | ((p[1] & 0x3F) << 6) | (p[2] & 0x3F);
        *pp += 3;
    } else if (cp >= 0xC0 && cp <= 0xDF) {
        cp = ((cp & 0x1F) << 6) | (p[1] & 0x3F);
        *pp += 2;
    } else {
        (*pp)++;
        return (int)cp;
    }
    return (int)cp;
}

static void build_chars(Fonts *fonts, const TextOpt *o, Ch **out, int *out_n) {
    int cap = 64, n = 0;
    Ch *ch = xmalloc((size_t)cap * sizeof(Ch));
    if (o->nsegs > 0) {
        int i;
        for (i = 0; i < o->nsegs; i++) {
            const Seg *seg = &o->segs[i];
            const char *p = seg->text;
            int want_bold = o->bold || seg->bold;
            FontFace *face = fonts_face(fonts, o->font, want_bold);
            int fake = want_bold && face && !face->is_bold;
            if (!face) face = fonts_any(fonts);
            if (!face) break;
            while (*p) {
                unsigned int cp = (unsigned int)utf8_next(&p);
                if (n >= cap) {
                    cap *= 2;
                    ch = realloc(ch, (size_t)cap * sizeof(Ch));
                }
                ch[n].cp = cp;
                ch[n].face = face;
                ch[n].fake_bold = fake;
                ch[n].underline = seg->underline;
                ch[n].adv = 0;
                ch[n].lsb = 0;
                n++;
            }
        }
    } else if (o->text) {
        const char *p = o->text;
        FontFace *face = fonts_face(fonts, o->font, o->bold);
        int fake = o->bold && face && !face->is_bold;
        if (!face) face = fonts_any(fonts);
        while (face && *p) {
            unsigned int cp = (unsigned int)utf8_next(&p);
            if (n >= cap) {
                cap *= 2;
                ch = realloc(ch, (size_t)cap * sizeof(Ch));
            }
            ch[n].cp = cp;
            ch[n].face = face;
            ch[n].fake_bold = fake;
            ch[n].underline = 0;
            ch[n].adv = 0;
            ch[n].lsb = 0;
            n++;
        }
    }
    *out = ch;
    *out_n = n;
}

static void compute_advances(Ch *ch, int n, float size_px) {
    int i;
    for (i = 0; i < n; i++) {
        float scale = stbtt_ScaleForPixelHeight(ch[i].face->info, size_px);
        int advance, lsb;
        stbtt_GetCodepointHMetrics(ch[i].face->info, (int)ch[i].cp, &advance,
                                   &lsb);
        ch[i].adv = (float)advance * scale;
        ch[i].lsb = (float)lsb * scale;
    }
}

typedef struct {
    int start;
    int len;
    float width;
} Line;

static int is_space_cp(unsigned int cp) {
    return cp == (unsigned int)' ' || cp == (unsigned int)'\t';
}

static int wrap_lines(const Ch *ch, int n, float w, Line **out, int *out_n) {
    Line *lines = NULL;
    int nlines = 0, cap = 0;
    int i = 0;
    int overflow = 0;
    while (i < n) {
        int j, end, next, k;
        float width, lw;
        int lastspace = -1;
        if (ch[i].cp == (unsigned int)'\n') {
            i++;
            continue;
        }
        j = i;
        width = 0;
        lastspace = -1;
        while (j < n && ch[j].cp != (unsigned int)'\n') {
            if (is_space_cp(ch[j].cp) && j > i) lastspace = j;
            if (width + ch[j].adv > w && j > i) break;
            width += ch[j].adv;
            j++;
        }
        if (j >= n || ch[j].cp == (unsigned int)'\n') {
            end = j;
            next = (j < n && ch[j].cp == (unsigned int)'\n') ? j + 1 : j;
        } else if (lastspace > i) {
            end = lastspace;
            next = lastspace + 1;
        } else {
            end = j;
            next = j;
        }
        while (end > i && is_space_cp(ch[end - 1].cp)) end--;
        if (end == i) {
            next = i;
            while (next < n && is_space_cp(ch[next].cp)) next++;
        }
        lw = 0;
        for (k = i; k < end; k++) lw += ch[k].adv;
        if (lw > w) overflow = 1;
        if (nlines >= cap) {
            cap = cap ? cap * 2 : 16;
            lines = realloc(lines, (size_t)cap * sizeof(Line));
        }
        lines[nlines].start = i;
        lines[nlines].len = end - i;
        lines[nlines].width = lw;
        nlines++;
        i = next;
    }
    *out = lines;
    *out_n = nlines;
    return overflow;
}

static void draw_char(Surface *s, FontFace *face, float scale, unsigned int cp,
                      int x, int y_baseline, int fake_bold, int underline,
                      int size_px) {
    int g = stbtt_FindGlyphIndex(face->info, (int)cp);
    int bw, bh, bx, by, i, j, xx;
    unsigned char *bmp;
    if (!g) return;
    bmp = stbtt_GetGlyphBitmap(face->info, scale, scale, g, &bw, &bh, &bx, &by);
    if (bmp) {
        for (xx = 0; xx < (fake_bold ? 2 : 1); xx++) {
            int base = x + xx;
            for (i = 0; i < bh; i++) {
                int row_y = y_baseline + by + i;
                if (row_y < 0 || row_y >= s->h) continue;
                for (j = 0; j < bw; j++) {
                    int px = base + bx + j;
                    unsigned char c = bmp[i * bw + j];
                    if (px < 0 || px >= s->w) continue;
                    /* stb levert dekking (255 = vol zwart), het oppervlak is
                       grijswaarde (0 = zwart, 255 = wit). surface_ink_at doet
                       de omkering en houdt de donkerste waarde aan. */
                    surface_ink_at(s, px, row_y, c);
                }
            }
        }
        stbtt_FreeBitmap(bmp, NULL);
    }
    if (underline) {
        int advance;
        int thick = size_px / 12;
        if (thick < 1) thick = 1;
        stbtt_GetCodepointHMetrics(face->info, (int)cp, &advance, NULL);
        surface_fill_rect(s, x, y_baseline + 2, (int)((float)advance * scale),
                          thick);
    }
}

int render_text(Fonts *fonts, Surface *s, int x, int y, int w, int h,
                const TextOpt *o) {
    Ch *ch = NULL;
    int n = 0;
    Line *lines = NULL;
    int nlines = 0;
    int overflow = 0;
    int size = o->size_px;
    int min_size = o->min_size_px > 0 ? o->min_size_px : 4;
    float line_h = (float)o->size_px * 1.15f;
    int tl = 0;
    int i;
    int y_offset = 0;

    if (!fonts || fonts->n_faces == 0) return 0;
    build_chars(fonts, o, &ch, &n);
    if (n == 0) {
        free(ch);
        return 0;
    }

    while (size >= min_size) {
        int fits = 1;
        float th;
        compute_advances(ch, n, (float)size);
        free(lines);
        lines = NULL;
        nlines = 0;
        overflow = wrap_lines(ch, n, (float)w, &lines, &nlines);
        line_h = (float)size * 1.15f;
        th = line_h * (float)nlines;
        if (h > 0 && th > (float)h) fits = 0;
        if (fits) break;
        size = (int)((float)size * 0.85f);
        if (size < min_size) size = min_size;
    }
    tl = (int)(line_h * (float)nlines);
    if (h > 0) {
        if (o->valign == 1) y_offset = (h - tl) / 2;
        else if (o->valign == 2) y_offset = h - tl;
        if (y_offset < 0) y_offset = 0;
    }

    for (i = 0; i < nlines; i++) {
        const Line *ln = &lines[i];
        float scale;
        float x_start = (float)x;
        int ascent, descent;
        int j;
        float cursor = 0;
        if (o->align == 1) x_start = (float)x + ((float)w - ln->width) / 2.0f;
        else if (o->align == 2) x_start = (float)x + (float)w - ln->width;
        scale = stbtt_ScaleForPixelHeight(ch[ln->start].face->info, (float)size);
        stbtt_GetFontVMetrics(ch[ln->start].face->info, &ascent, &descent, NULL);
        {
            int baseline = y + y_offset + (int)((float)size * 1.15f) * i +
                           (int)((float)ascent * scale);
            for (j = 0; j < ln->len; j++) {
                int ci = ln->start + j;
                Ch *c = &ch[ci];
                draw_char(s, c->face, scale, c->cp, (int)(x_start + cursor),
                          baseline, c->fake_bold, c->underline, size);
                cursor += c->adv;
            }
        }
    }

    free(lines);
    free(ch);
    return overflow;
}
