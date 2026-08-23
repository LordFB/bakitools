#ifndef _WIN32
/* popen(), pclose() and WEXITSTATUS are POSIX APIs.  With glibc and
   -std=c11 their declarations are hidden unless a POSIX feature level is
   selected.  An implicit popen() declaration truncates the returned FILE *
   on 64-bit Linux and makes `bakelabel printers`/`print` crash at runtime. */
#define _POSIX_C_SOURCE 200809L
#endif

#include "common.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#include <windows.h>
#include <winspool.h>
#include <wchar.h>

static void json_escape(char *out, size_t outsz, const char *in) {
    size_t o = 0;
    for (; *in && o + 6 < outsz; in++) {
        if (*in == '"' || *in == '\\') {
            out[o++] = '\\';
            out[o++] = *in;
        } else if (*in == '\n') {
            out[o++] = '\\';
            out[o++] = 'n';
        } else {
            out[o++] = *in;
        }
    }
    out[o] = 0;
}

int print_raw(const char *printer, const unsigned char *data, int len,
              char *err, size_t errsz) {
    HANDLE h = NULL;
    DOC_INFO_1W di;
    DWORD written = 0;
    WCHAR wname[1024];
    err[0] = 0;
    if (MultiByteToWideChar(CP_UTF8, 0, printer, -1, wname, 1024) == 0) {
        snprintf(err, errsz, "invalid printer name");
        return -1;
    }
    if (!OpenPrinterW(wname, &h, NULL)) {
        snprintf(err, errsz, "OpenPrinter failed (%lu)", GetLastError());
        return -1;
    }
    memset(&di, 0, sizeof(di));
    di.pDocName = L"bakelabel";
    di.pOutputFile = NULL;
    di.pDatatype = L"RAW";
    if (!StartDocPrinterW(h, 1, (LPBYTE)&di)) {
        snprintf(err, errsz, "StartDocPrinter failed (%lu)", GetLastError());
        ClosePrinter(h);
        return -1;
    }
    if (!StartPagePrinter(h)) {
        snprintf(err, errsz, "StartPagePrinter failed (%lu)", GetLastError());
        EndDocPrinter(h);
        ClosePrinter(h);
        return -1;
    }
    {
        DWORD total = 0;
        while (total < (DWORD)len) {
            written = 0;
            if (!WritePrinter(h, (LPBYTE)(data + total), (DWORD)len - total,
                              &written) || written == 0) {
                snprintf(err, errsz, "WritePrinter failed (%lu)", GetLastError());
                EndPagePrinter(h);
                EndDocPrinter(h);
                ClosePrinter(h);
                return -1;
            }
            total += written;
        }
    }
    EndPagePrinter(h);
    EndDocPrinter(h);
    ClosePrinter(h);
    return 0;
}

int print_list_printers(char *out, size_t outsz) {
    DWORD needed = 0, returned = 0;
    PRINTER_INFO_1W *arr;
    DWORD i;
    size_t used = 0;
    WCHAR def[512] = L"";
    DWORD defsz = 512;
    BOOL has_def = GetDefaultPrinterW(def, &defsz);

    EnumPrintersW(PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS, NULL, 1, NULL,
                  0, &needed, &returned);
    if (needed == 0) {
        snprintf(out, outsz, "[]");
        return 0;
    }
    arr = (PRINTER_INFO_1W *)xmalloc((size_t)needed);
    if (!EnumPrintersW(PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS, NULL, 1,
                       (LPBYTE)arr, needed, &needed, &returned)) {
        free(arr);
        snprintf(out, outsz, "[]");
        return 0;
    }
    used += (size_t)snprintf(out + used, outsz - used, "[");
    for (i = 0; i < returned; i++) {
        char name[512];
        char esc[1024];
        if (!arr[i].pName) continue;
        if (WideCharToMultiByte(CP_UTF8, 0, arr[i].pName, -1, name,
                                sizeof(name), NULL, NULL) == 0)
            continue;
        json_escape(esc, sizeof(esc), name);
        if (used > 1)
            used += (size_t)snprintf(out + used, outsz - used, ",");
        used += (size_t)snprintf(out + used, outsz - used,
                                 "{\"name\":\"%s\",\"default\":%s}", esc,
                                 (has_def && wcscmp(arr[i].pName, def) == 0)
                                     ? "true"
                                     : "false");
    }
    snprintf(out + used, outsz - used, "]");
    free(arr);
    return 0;
}

#else

#include <sys/wait.h>
#include <unistd.h>

static void shell_quote(const char *in, char *out, size_t outsz) {
    size_t o = 0;
    out[o++] = '\'';
    for (; *in && o + 4 < outsz; in++) {
        if (*in == '\'') {
            out[o++] = '\'';
            out[o++] = '\\';
            out[o++] = '\'';
            out[o++] = '\'';
        } else {
            out[o++] = *in;
        }
    }
    out[o++] = '\'';
    out[o] = 0;
}

int print_raw(const char *printer, const unsigned char *data, int len,
              char *err, size_t errsz) {
    char q[1024];
    char cmd[1100];
    FILE *f;
    int rc;
    err[0] = 0;
    shell_quote(printer, q, sizeof(q));
    snprintf(cmd, sizeof(cmd), "lp -d %s -o raw", q);
    f = popen(cmd, "w");
    if (!f) {
        snprintf(err, errsz, "could not start lp");
        return -1;
    }
    if (fwrite(data, 1, (size_t)len, f) != (size_t)len) {
        snprintf(err, errsz, "write to lp failed");
        pclose(f);
        return -1;
    }
    rc = pclose(f);
    if (rc == -1) {
        snprintf(err, errsz, "could not wait for lp");
        return -1;
    }
    if (!WIFEXITED(rc) || WEXITSTATUS(rc) != 0) {
        if (WIFEXITED(rc))
            snprintf(err, errsz, "lp exited with status %d", WEXITSTATUS(rc));
        else
            snprintf(err, errsz, "lp was terminated by a signal");
        return -1;
    }
    return 0;
}

int print_list_printers(char *out, size_t outsz) {
    FILE *f = popen("LC_ALL=C lpstat -p 2>/dev/null", "r");
    char line[1024];
    size_t used = 0;
    if (!f) {
        snprintf(out, outsz, "[]");
        return 0;
    }
    used += (size_t)snprintf(out + used, outsz - used, "[");
    while (fgets(line, sizeof(line), f)) {
        char *p;
        char *end;
        char esc[1024];
        if (strncmp(line, "printer ", 8) != 0) continue;
        p = line + 8;
        end = strchr(p, ' ');
        if (end) *end = 0;
        end = p + strlen(p);
        while (end > p && (end[-1] == ' ' || end[-1] == '\n' || end[-1] == '\r'))
            *--end = 0;
        if (!*p) continue;
        {
            size_t o = 0;
            for (; *p && o + 4 < sizeof(esc); p++) {
                if (*p == '"' || *p == '\\') {
                    esc[o++] = '\\';
                    esc[o++] = *p;
                } else {
                    esc[o++] = *p;
                }
            }
            esc[o] = 0;
        }
        if (used > 1) used += (size_t)snprintf(out + used, outsz - used, ",");
        used += (size_t)snprintf(out + used, outsz - used,
                                 "{\"name\":\"%s\",\"default\":false}", esc);
    }
    pclose(f);
    snprintf(out + used, outsz - used, "]");
    return 0;
}

#endif
