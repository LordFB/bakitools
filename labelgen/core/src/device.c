#include "device.h"

#include "common.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static const QlModel MODELS[] = {
    {"QL-500", 90, 0, 0, 0, 0, 0, 0, 200},
    {"QL-550", 90, 0, 0, 1, 1, 0, 0, 200},
    {"QL-560", 90, 0, 0, 1, 1, 0, 0, 200},
    {"QL-570", 90, 0, 0, 1, 1, 0, 0, 200},
    {"QL-580N", 90, 0, 1, 1, 1, 1, 0, 200},
    {"QL-650TD", 90, 0, 1, 1, 1, 1, 0, 200},
    {"QL-700", 90, 0, 0, 1, 1, 0, 0, 200},
    {"QL-710W", 90, 0, 1, 1, 1, 1, 0, 200},
    {"QL-720NW", 90, 0, 1, 1, 1, 1, 0, 200},
    {"QL-800", 90, 0, 1, 1, 1, 0, 1, 400},
    {"QL-810W", 90, 0, 1, 1, 1, 1, 1, 400},
    {"QL-820NWB", 90, 0, 1, 1, 1, 1, 1, 400},
    {"QL-1050", 162, 44, 1, 1, 1, 1, 0, 200},
    {"QL-1060N", 162, 44, 1, 1, 1, 1, 0, 200},
    {"QL-1100", 162, 44, 1, 1, 1, 1, 0, 200},
    {"QL-1110NWB", 162, 44, 1, 1, 1, 1, 0, 200},
    {"QL-1115NWB", 162, 44, 1, 1, 1, 1, 0, 200},
    {"PT-P750W", 16, 0, 1, 1, 1, 1, 0, 200},
    {"PT-P900W", 70, 0, 1, 1, 1, 1, 0, 200},
    {NULL, 0, 0, 0, 0, 0, 0, 0, 0},
};

static const QlLabel LABELS[] = {
    {"12", 12, 0, 0, 106, 0, 29, 35},
    {"29", 29, 0, 0, 306, 0, 6, 35},
    {"38", 38, 0, 0, 413, 0, 12, 35},
    {"50", 50, 0, 0, 554, 0, 12, 35},
    {"54", 54, 0, 0, 590, 0, 0, 35},
    {"62", 62, 0, 0, 696, 0, 12, 35},
    {"102", 102, 0, 0, 1164, 0, 12, 35},
    {"103", 104, 0, 0, 1200, 0, 12, 35},
    {"17x54", 17, 54, 1, 165, 566, 0, 0},
    {"17x87", 17, 87, 1, 165, 956, 0, 0},
    {"23x23", 23, 23, 1, 202, 202, 42, 0},
    {"29x42", 29, 42, 1, 306, 425, 6, 0},
    {"29x90", 29, 90, 1, 306, 991, 6, 0},
    {"39x90", 38, 90, 1, 413, 991, 12, 0},
    {"39x48", 39, 48, 1, 425, 495, 6, 0},
    {"52x29", 52, 29, 1, 578, 271, 0, 0},
    {"60x86", 60, 87, 1, 672, 954, 18, 0},
    {"62x29", 62, 29, 1, 696, 271, 12, 0},
    {"62x100", 62, 100, 1, 696, 1109, 12, 0},
    {"102x51", 102, 51, 1, 1164, 526, 12, 0},
    {"102x152", 102, 153, 1, 1164, 1660, 12, 0},
    {"103x164", 104, 164, 1, 1200, 1822, 12, 0},
    {"d12", 12, 12, 2, 94, 94, 113, 35},
    {"d24", 24, 24, 2, 236, 236, 42, 0},
    {"d58", 58, 58, 2, 618, 618, 51, 0},
    {"pt24", 24, 0, 3, 128, 0, 0, 14},
    {NULL, 0, 0, 0, 0, 0, 0, 0},
};

const QlModel *device_model_find(const char *id) {
    int i;
    for (i = 0; MODELS[i].id; i++)
        if (str_ci_eq(MODELS[i].id, id)) return &MODELS[i];
    return NULL;
}

const QlModel *device_model_default(void) { return &MODELS[6]; }

const QlLabel *device_label_find(const char *id) {
    int i;
    for (i = 0; LABELS[i].id; i++)
        if (str_ci_eq(LABELS[i].id, id)) return &LABELS[i];
    return NULL;
}

static int packbits_encode(const unsigned char *in, int n, unsigned char *out) {
    int i = 0, o = 0;
    while (i < n) {
        int run = 1;
        while (run < 128 && i + run < n && in[i + run] == in[i]) run++;
        if (run >= 2) {
            out[o++] = (unsigned char)(257 - run);
            out[o++] = in[i];
            i += run;
        } else {
            int lit_start = i;
            while (i < n && (i - lit_start) < 128) {
                int r2 = 1;
                while (r2 < 128 && i + r2 < n && in[i + r2] == in[i]) r2++;
                if (r2 >= 2) break;
                i++;
            }
            out[o++] = (unsigned char)((i - lit_start) - 1);
            memcpy(out + o, in + lit_start, (size_t)(i - lit_start));
            o += i - lit_start;
        }
    }
    return o;
}

typedef struct {
    unsigned char *d;
    int len;
    int cap;
} Buf;

static void buf_add(Buf *b, const void *data, int n) {
    if (b->len + n > b->cap) {
        b->cap = (b->len + n) * 2 + 16;
        b->d = realloc(b->d, (size_t)b->cap);
    }
    memcpy(b->d + b->len, data, (size_t)n);
    b->len += n;
}

static void buf_add_byte(Buf *b, unsigned char c) { buf_add(b, &c, 1); }

static void pack_row(const unsigned char *printable_row, int pw, int offset,
                     int dev_w, unsigned char *out) {
    int x;
    int byte = 0;
    int nbytes = dev_w / 8;
    memset(out, 0, (size_t)nbytes);
    for (x = 0; x < dev_w; x++) {
        int on = 0;
        /* Brother's print head consumes every raster row right-to-left.  This
           mirrors brother_ql's FLIP_LEFT_RIGHT step and keeps the requested
           right margin on printers whose head is wider than the label. */
        int px = pw - 1 - (x - offset);
        if (px >= 0 && px < pw && printable_row) {
            int lum = printable_row[px];
            if (lum < 128) on = 1;
        }
        if (on) byte |= (0x80 >> (x & 7));
        if ((x & 7) == 7 || x == dev_w - 1) {
            out[x >> 3] = (unsigned char)byte;
            byte = 0;
        }
    }
}

int device_raster_encode(const QlModel *m, const QlLabel *l,
                         const unsigned char *printable, int pw, int ph,
                         int cut, unsigned char **out, int *out_len) {
    Buf b = {NULL, 0, 0};
    int dev_w = m->bytes_per_row * 8;
    int offset = l->offset_r + m->additional_offset_r;
    int row;
    int mtype = (l->die_cut == 1 || l->die_cut == 2) ? 0x0B
                : (l->die_cut == 3 ? 0x00 : 0x0A);
    int flags = 0x80 | 0x02 | 0x04 | 0x08 | 0x40;
    unsigned char rn[4];
    int row_bytes = dev_w / 8;

    if (pw != l->dots_print_w) return -1;
    if (offset < 0) offset = 0;

    if (m->mode_setting) {
        buf_add(&b, "\x1B\x69\x61\x01", 4);
    }
    {
        unsigned char z[400];
        memset(z, 0, sizeof(z));
        buf_add(&b, z, m->num_invalidate_bytes);
    }
    buf_add(&b, "\x1b@", 2);
    if (m->mode_setting) {
        buf_add(&b, "\x1B\x69\x61\x01", 4);
    }
    buf_add(&b, "\x1B\x69\x53", 3);

    buf_add(&b, "\x1B\x69\x7A", 3);
    buf_add_byte(&b, (unsigned char)flags);
    buf_add_byte(&b, (unsigned char)mtype);
    buf_add_byte(&b, (unsigned char)l->tape_w);
    buf_add_byte(&b, (unsigned char)l->tape_h);
    rn[0] = (unsigned char)(ph & 0xFF);
    rn[1] = (unsigned char)((ph >> 8) & 0xFF);
    rn[2] = (unsigned char)((ph >> 16) & 0xFF);
    rn[3] = (unsigned char)((ph >> 24) & 0xFF);
    buf_add(&b, rn, 4);
    buf_add_byte(&b, 0);
    buf_add_byte(&b, 0);

    if (m->cutting) {
        buf_add(&b, "\x1B\x69\x4D", 3);
        buf_add_byte(&b, cut ? 0x40 : 0x00);
        buf_add(&b, "\x1B\x69\x41", 3);
        buf_add_byte(&b, 0x01);
    }
    if (m->expanded_mode) {
        buf_add(&b, "\x1B\x69\x4B", 3);
        buf_add_byte(&b, cut ? 0x08 : 0x00);
    }
    buf_add(&b, "\x1B\x69\x64", 3);
    buf_add_byte(&b, (unsigned char)(l->feed_margin & 0xFF));
    buf_add_byte(&b, (unsigned char)((l->feed_margin >> 8) & 0xFF));

    if (m->compression) {
        buf_add_byte(&b, 0x4D);
        buf_add_byte(&b, 0x02);
    }

    {
        unsigned char cbuf[4096];
        for (row = 0; row < ph; row++) {
            int clen = 0;
            buf_add_byte(&b, 0x67);
            buf_add_byte(&b, 0x00);
            if (m->compression) {
                pack_row(printable + (size_t)row * (size_t)pw, pw, offset,
                         dev_w, cbuf);
                clen = packbits_encode(cbuf, row_bytes, cbuf + row_bytes);
                if (clen >= row_bytes || clen > 255) clen = 0;
            }
            if (clen > 0) {
                buf_add_byte(&b, (unsigned char)clen);
                buf_add(&b, cbuf + row_bytes, clen);
            } else {
                pack_row(printable + (size_t)row * (size_t)pw, pw, offset,
                         dev_w, cbuf);
                buf_add_byte(&b, (unsigned char)row_bytes);
                buf_add(&b, cbuf, row_bytes);
            }
        }
    }
    buf_add_byte(&b, 0x1A);

    *out = b.d;
    *out_len = b.len;
    return 0;
}

int device_pcl_encode(const unsigned char *printable, int pw, int ph,
                      unsigned char **out, int *out_len) {
    Buf b = {NULL, 0, 0};
    int row_bytes = (pw + 7) / 8;
    int y;
    char hdr[128];
    buf_add(&b, "\x1b" "E", 2);
    buf_add(&b, "\x1B*t300R", 7);
    buf_add(&b, "\x1B*r0A", 5);
    snprintf(hdr, sizeof(hdr), "\x1B*r%dS", pw);
    buf_add(&b, hdr, (int)strlen(hdr));
    snprintf(hdr, sizeof(hdr), "\x1B*r%dT", ph);
    buf_add(&b, hdr, (int)strlen(hdr));
    for (y = 0; y < ph; y++) {
        unsigned char packed[4096];
        int x;
        int len = row_bytes;
        memset(packed, 0, (size_t)row_bytes);
        for (x = 0; x < row_bytes * 8; x++) {
            int on = 0;
            if (x < pw) {
                int lum = printable[(size_t)y * (size_t)pw + (size_t)x];
                if (lum < 128) on = 1;
            }
            if (on) packed[x >> 3] |= (unsigned char)(0x80 >> (x & 7));
        }
        snprintf(hdr, sizeof(hdr), "\x1B*b%dW", len);
        buf_add(&b, hdr, (int)strlen(hdr));
        buf_add(&b, packed, len);
    }
    buf_add(&b, "\x1B*rC", 3);
    buf_add(&b, "\x1B*rB", 3);
    buf_add(&b, "\x0C", 1);
    *out = b.d;
    *out_len = b.len;
    return 0;
}
