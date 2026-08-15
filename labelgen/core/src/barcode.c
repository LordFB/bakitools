#include "barcode.h"
#include "render.h"

#include "common.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "qrcodegen.h"

static const char *EAN_L[10] = {
    "0001101", "0011001", "0010011", "0111101", "0100011",
    "0110001", "0101111", "0111011", "0110111", "0001011",
};
static const char *EAN_G[10] = {
    "0100111", "0110011", "0011011", "0100001", "0011101",
    "0111001", "0000101", "0010001", "0001001", "0010111",
};
static const char *EAN_R[10] = {
    "1110010", "1100110", "1101100", "1000010", "1011100",
    "1001110", "1010000", "1000100", "1001000", "1110100",
};
static const char *EAN_PARITY[10] = {
    "LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG",
    "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL",
};

static void draw_modules(Surface *s, const int *mods, int nmods, int scale,
                         int x, int y, int bar_h, int box_w, int align) {
    int total = nmods * scale;
    int x0 = x;
    int i;
    if (align == 1) x0 = x + (box_w - total) / 2;
    else if (align == 2) x0 = x + box_w - total;
    for (i = 0; i < nmods; i++) {
        if (mods[i]) surface_fill_rect(s, x0 + i * scale, y, scale, bar_h);
    }
}

int barcode_ean13_checksum(const char *digits) {
    int sum = 0;
    int i, len = 0;
    int check;
    for (i = 0; digits[i]; i++) {
        if (digits[i] < '0' || digits[i] > '9') continue;
        len++;
    }
    if (len != 12 && len != 13) return -1;
    i = 0;
    for (len = 0; digits[len]; len++) {
        int d;
        if (digits[len] < '0' || digits[len] > '9') continue;
        d = digits[len] - '0';
        sum += (i % 2 == 0) ? d : d * 3;
        i++;
    }
    check = (10 - (sum % 10)) % 10;
    return check;
}

int barcode_ean13_valid(const char *digits) {
    int len = 0, i;
    for (i = 0; digits[i]; i++)
        if (digits[i] >= '0' && digits[i] <= '9') len++;
    if (len != 13) return 0;
    return 1;
}

static int ean13_render(Surface *s, const char *data, int x, int y, int w,
                        int h, int align) {
    int d[13];
    int nd = 0;
    int i, j;
    int mods[95];
    int m = 0;
    int scale;
    int overflow = 0;
    const char *parity;

    for (i = 0; data[i] && nd < 13; i++) {
        if (data[i] >= '0' && data[i] <= '9') d[nd++] = data[i] - '0';
    }
    if (nd == 12) {
        d[12] = barcode_ean13_checksum(data);
        if (d[12] < 0) return -1;
        nd = 13;
    } else if (nd != 13) {
        return -1;
    }

    {
        const char *start = "101";
        const char *mid = "01010";
        const char *end = "101";
        for (j = 0; j < 3; j++) mods[m++] = start[j] == '1';
        parity = EAN_PARITY[d[0]];
        for (i = 0; i < 6; i++) {
            const char *pat =
                parity[i] == 'L' ? EAN_L[d[i + 1]] : EAN_G[d[i + 1]];
            for (j = 0; j < 7; j++) mods[m++] = pat[j] == '1';
        }
        for (j = 0; j < 5; j++) mods[m++] = mid[j] == '1';
        for (i = 0; i < 6; i++) {
            const char *pat = EAN_R[d[i + 7]];
            for (j = 0; j < 7; j++) mods[m++] = pat[j] == '1';
        }
        for (j = 0; j < 3; j++) mods[m++] = end[j] == '1';
    }

    scale = w / 95;
    if (scale < 1) {
        scale = 1;
        overflow = 1;
    }
    draw_modules(s, mods, 95, scale, x, y, h, w, align);
    return overflow;
}

static const char *CODE128_TABLE[107] = {
    "212222", "222122", "222221", "121223", "121322", "131222", "122213",
    "122312", "132212", "221213", "221312", "231212", "112232", "122132",
    "122231", "113222", "123122", "123221", "223211", "221132", "221231",
    "213212", "223112", "312131", "311222", "321122", "321221", "312212",
    "322112", "322211", "212123", "212321", "232121", "111323", "131123",
    "131321", "112313", "132113", "132311", "211313", "231113", "231311",
    "112133", "112331", "132131", "113123", "113321", "133121", "313121",
    "211331", "231131", "213113", "213311", "213131", "311123", "311321",
    "331121", "312113", "312311", "332111", "314111", "221411", "431111",
    "111224", "111422", "121124", "121421", "141122", "141221", "112214",
    "112412", "122114", "122411", "142112", "142211", "241211", "221114",
    "413111", "241112", "134111", "111242", "121142", "121241", "114212",
    "124112", "124211", "411212", "421112", "421211", "212141", "214121",
    "412121", "111143", "111341", "131141", "114113", "114311", "411113",
    "411311", "113141", "114131", "311141", "411131", "211412", "211214",
    "211232", "2331112",
};

static int all_digits(const char *s) {
    if (!*s) return 0;
    for (; *s; s++)
        if (*s < '0' || *s > '9') return 0;
    return 1;
}

static void push_symbol(int *mods, int *m, int code) {
    const char *pat = CODE128_TABLE[code];
    int i;
    for (i = 0; pat[i]; i++) {
        int run = pat[i] - '0';
        int v = (i % 2 == 0) ? 1 : 0;
        int j;
        for (j = 0; j < run; j++) mods[(*m)++] = v;
    }
}

static int code128_render(Surface *s, const char *data, int x, int y, int w,
                          int h, int align) {
    int mods[1200];
    int m = 0;
    int i;
    int n;
    int checksum, total;
    int scale, overflow = 0;
    int use_c;
    int data_vals[200];
    int ndv = 0;

    use_c = all_digits(data) && (int)strlen(data) % 2 == 0;
    if (use_c) {
        for (i = 0; data[i]; i += 2) {
            int v = (data[i] - '0') * 10 + (data[i + 1] - '0');
            data_vals[ndv++] = v;
        }
        push_symbol(mods, &m, 105);
        for (i = 0; i < ndv; i++) push_symbol(mods, &m, data_vals[i]);
    } else {
        if ((int)strlen(data) > 0) {
            push_symbol(mods, &m, 104);
            for (i = 0; data[i]; i++) {
                int v = (unsigned char)data[i] - 32;
                if (v < 0 || v > 95) return -1;
                data_vals[ndv++] = v;
                push_symbol(mods, &m, v);
            }
        }
    }
    n = ndv;
    checksum = use_c ? 105 : 104;
    for (i = 0; i < n; i++)
        checksum = (checksum + data_vals[i] * (i + 1)) % 103;
    push_symbol(mods, &m, checksum);
    push_symbol(mods, &m, 106);

    total = m;
    scale = (w - 20) / total;
    if (scale < 1) {
        scale = 1;
        overflow = 1;
    }
    draw_modules(s, mods, m, scale, x + 10, y, h, w, align);
    return overflow;
}

static int qr_render(Surface *s, const char *data, int x, int y, int w, int h,
                     int align) {
    uint8_t qr[qrcodegen_BUFFER_LEN_MAX];
    uint8_t tmp[qrcodegen_BUFFER_LEN_MAX];
    int ok;
    int size, i, j;
    int scale, total, x0, y0;
    ok = qrcodegen_encodeText(data, tmp, qr, qrcodegen_Ecc_MEDIUM,
                              qrcodegen_VERSION_MIN, qrcodegen_VERSION_MAX,
                              qrcodegen_Mask_AUTO, true);
    if (!ok) return -1;
    size = qrcodegen_getSize(qr);
    scale = (w < h ? w : h) / (size + 4);
    if (scale < 1) {
        scale = 1;
    }
    total = (size + 4) * scale;
    x0 = x;
    if (align == 1) x0 = x + (w - total) / 2;
    else if (align == 2) x0 = x + w - total;
    y0 = y + (h - total) / 2;
    for (j = 0; j < size + 4; j++) {
        for (i = 0; i < size + 4; i++) {
            int on;
            if (i < 2 || i >= size + 2 || j < 2 || j >= size + 2)
                on = 0;
            else
                on = qrcodegen_getModule(qr, i - 2, j - 2);
            if (on) surface_fill_rect(s, x0 + i * scale, y0 + j * scale, scale,
                                      scale);
        }
    }
    return 0;
}

int render_barcode(Surface *s, const char *data, const char *format, int x,
                   int y, int w, int h, int align) {
    if (!data || !*data) return 0;
    if (str_ci_eq(format, "ean13") || str_ci_eq(format, "ean"))
        return ean13_render(s, data, x, y, w, h, align);
    if (str_ci_eq(format, "code128") || str_ci_eq(format, "128"))
        return code128_render(s, data, x, y, w, h, align);
    if (str_ci_eq(format, "qr"))
        return qr_render(s, data, x, y, w, h, align);
    return -1;
}

int render_qr(Surface *s, const char *data, int x, int y, int w, int h,
              int align) {
    return qr_render(s, data, x, y, w, h, align);
}
