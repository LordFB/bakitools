#include "common.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#include <string.h>
#else
#include <strings.h>
#endif

void *xmalloc(size_t n) {
    void *p = malloc(n ? n : 1);
    if (!p) {
        fprintf(stderr, "out of memory\n");
        exit(1);
    }
    return p;
}

void *xcalloc(size_t n, size_t sz) {
    void *p = calloc(n ? n : 1, sz ? sz : 1);
    if (!p) {
        fprintf(stderr, "out of memory\n");
        exit(1);
    }
    return p;
}

char *xstrdup(const char *s) {
    if (!s) return NULL;
    size_t n = strlen(s) + 1;
    char *p = xmalloc(n);
    memcpy(p, s, n);
    return p;
}

char *xstrndup(const char *s, size_t n) {
    char *p = xmalloc(n + 1);
    memcpy(p, s, n);
    p[n] = 0;
    return p;
}

int str_ci_eq(const char *a, const char *b) {
    if (!a || !b) return a == b;
    for (;;) {
        unsigned char ca = (unsigned char)*a;
        unsigned char cb = (unsigned char)*b;
        if (ca >= 'A' && ca <= 'Z') ca += 32;
        if (cb >= 'A' && cb <= 'Z') cb += 32;
        if (ca != cb) return 0;
        if (!ca) return 1;
        a++;
        b++;
    }
}

int str_is_empty(const char *s) {
    return !s || !*s;
}

int fmt_nl_decimal(char *out, size_t outsz, double v, int decimals) {
    char buf[64];
    char *p;
    snprintf(buf, sizeof(buf), "%.*f", decimals, v);
    p = strchr(buf, '.');
    if (p) *p = ',';
    snprintf(out, outsz, "%s", buf);
    return 0;
}

int fmt_nl_price(char *out, size_t outsz, double v) {
    char buf[64];
    char *p;
    snprintf(buf, sizeof(buf), "%.2f", v);
    p = strchr(buf, '.');
    if (p) *p = ',';
    snprintf(out, outsz, "\xE2\x82\xAC%s", buf);
    return 0;
}

static const char b64tab[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

char *base64_encode(const unsigned char *data, int len) {
    int olen = ((len + 2) / 3) * 4;
    char *out = xmalloc((size_t)olen + 1);
    int i, o = 0;
    for (i = 0; i < len; i += 3) {
        unsigned v = (unsigned)data[i] << 16;
        int rem = len - i;
        if (rem > 1) v |= (unsigned)data[i + 1] << 8;
        if (rem > 2) v |= (unsigned)data[i + 2];
        out[o++] = b64tab[(v >> 18) & 63];
        out[o++] = b64tab[(v >> 12) & 63];
        out[o++] = rem > 1 ? b64tab[(v >> 6) & 63] : '=';
        out[o++] = rem > 2 ? b64tab[v & 63] : '=';
    }
    out[o] = 0;
    return out;
}

static int b64val(int c) {
    if (c >= 'A' && c <= 'Z') return c - 'A';
    if (c >= 'a' && c <= 'z') return c - 'a' + 26;
    if (c >= '0' && c <= '9') return c - '0' + 52;
    if (c == '+') return 62;
    if (c == '/') return 63;
    return -1;
}

unsigned char *base64_decode(const char *s, int *out_len) {
    int len = (int)strlen(s);
    int cap = (len / 4) * 3 + 3;
    unsigned char *out = xmalloc((size_t)cap + 1);
    int o = 0;
    int i = 0;
    unsigned buf = 0;
    int bits = 0;
    for (; s[i]; i++) {
        int v = b64val((unsigned char)s[i]);
        if (v < 0) {
            if (s[i] == '=') break;
            continue;
        }
        buf = (buf << 6) | (unsigned)v;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            out[o++] = (unsigned char)((buf >> bits) & 0xFF);
        }
    }
    out[o] = 0;
    if (out_len) *out_len = o;
    return out;
}

char *read_file(const char *path, long *out_len) {
    FILE *f = fopen(path, "rb");
    long len;
    char *buf;
    if (!f) return NULL;
    fseek(f, 0, SEEK_END);
    len = ftell(f);
    fseek(f, 0, SEEK_SET);
    buf = xmalloc((size_t)len + 1);
    if (fread(buf, 1, (size_t)len, f) != (size_t)len) {
        fclose(f);
        free(buf);
        return NULL;
    }
    buf[len] = 0;
    fclose(f);
    if (out_len) *out_len = len;
    return buf;
}
