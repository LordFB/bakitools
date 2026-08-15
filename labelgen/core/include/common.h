#ifndef BAKELABEL_COMMON_H
#define BAKELABEL_COMMON_H

#include <stddef.h>

void *xmalloc(size_t n);
void *xcalloc(size_t n, size_t sz);
char *xstrdup(const char *s);
char *xstrndup(const char *s, size_t n);
int str_ci_eq(const char *a, const char *b);
int str_is_empty(const char *s);
int fmt_nl_decimal(char *out, size_t outsz, double v, int decimals);
int fmt_nl_price(char *out, size_t outsz, double v);
char *base64_encode(const unsigned char *data, int len);
unsigned char *base64_decode(const char *s, int *out_len);
char *read_file(const char *path, long *out_len);

#endif
