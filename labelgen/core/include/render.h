#ifndef BAKELABEL_RENDER_H
#define BAKELABEL_RENDER_H

#include "font.h"
#include "label.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef struct Surface {
    int w;
    int h;
    unsigned char *px;
} Surface;

Surface *surface_new(int w, int h);
void surface_free(Surface *s);
int surface_w(const Surface *s);
int surface_h(const Surface *s);
void surface_clear(Surface *s);
void surface_ink_at(Surface *s, int x, int y, unsigned char cov);
void surface_fill_rect(Surface *s, int x, int y, int w, int h);
void surface_threshold(Surface *s);
int surface_write_png(const Surface *s, const char *path);
unsigned char *surface_png_mem(const Surface *s, int *out_len);

typedef struct {
    const char *text;
    const Seg *segs;
    int nsegs;
    const char *font;
    int size_px;
    int bold;
    int align;
    int valign;
    int shrink;
    int min_size_px;
} TextOpt;

int render_text(Fonts *fonts, Surface *s, int x, int y, int w, int h,
                const TextOpt *o);
int render_barcode(Surface *s, const char *data, const char *format, int x,
                   int y, int w, int h, int align);
int render_qr(Surface *s, const char *data, int x, int y, int w, int h,
              int align);

#ifdef __cplusplus
}
#endif

#endif
