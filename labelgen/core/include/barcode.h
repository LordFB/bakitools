#ifndef BAKELABEL_BARCODE_H
#define BAKELABEL_BARCODE_H

#ifdef __cplusplus
extern "C" {
#endif

int barcode_ean13_checksum(const char *digits);
int barcode_ean13_valid(const char *digits);

#ifdef __cplusplus
}
#endif

#endif
