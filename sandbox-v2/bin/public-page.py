"""Fetch a bounded public HTTP document. DNS validation and connection use the same addresses."""
import http.client
import ipaddress
import json
import socket
import ssl
import sys
from urllib.parse import quote, urljoin, urlsplit, urlunsplit

MAX_BYTES = 2_000_000


def connect_public(host, port):
    records = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    for _, _, _, _, address in records:
        ip = ipaddress.ip_address(address[0])
        embedded = getattr(ip, 'ipv4_mapped', None)
        if (not ip.is_global or ip.is_multicast or ip.is_reserved
                or (ip.version == 6 and (embedded or ip.sixtofour or ip.teredo
                    or ip in ipaddress.ip_network('64:ff9b::/96')))):
            raise ValueError('仅允许访问公网地址')
    for family, kind, proto, _, address in records:
        sock = socket.socket(family, kind, proto)
        sock.settimeout(8)
        try:
            sock.connect(address)
            return sock
        except OSError:
            sock.close()
    raise ValueError('公网地址连接失败')


def read_page(url):
    for _ in range(6):
        parts = urlsplit(url)
        if (parts.scheme not in ('http', 'https') or not parts.hostname or parts.username is not None
                or parts.password is not None or '%' in parts.hostname or parts.port not in (None, 80, 443)):
            raise ValueError('网址和端口须为普通公开网页')
        host = parts.hostname.encode('idna').decode()
        port = parts.port or (443 if parts.scheme == 'https' else 80)
        conn = http.client.HTTPConnection(host, port, timeout=8)
        try:
            conn.sock = connect_public(host, port)
            if parts.scheme == 'https':
                conn.sock = ssl.create_default_context().wrap_socket(conn.sock, server_hostname=host)
            target = quote(urlunsplit(('', '', parts.path or '/', parts.query, '')), safe="/%:@-._~!$&'()*+,;=?")
            conn.request('GET', target, headers={'User-Agent': 'Mozilla/5.0 (compatible; PlazaReport/1.0)', 'Accept-Encoding': 'identity'})
            response = conn.getresponse()
            if response.status in (301, 302, 303, 307, 308):
                dest = response.getheader('Location')
                if not dest:
                    raise ValueError('网页重定向无目的地址')
                url = urljoin(url, dest)
                continue
            if not 200 <= response.status < 300:
                raise ValueError('网页返回 HTTP ' + str(response.status))
            mime = response.headers.get_content_type()
            if mime not in ('text/html', 'text/plain', 'application/xhtml+xml', 'text/xml', 'application/xml'):
                raise ValueError('仅支持网页和文本')
            data = response.read(MAX_BYTES + 1)
            if len(data) > MAX_BYTES:
                raise ValueError('网页超出读取上限')
            encoding = response.headers.get_content_charset() or 'utf-8'
            return {'url': url, 'html': data.decode(encoding, 'replace')}
        finally:
            conn.close()
    raise ValueError('网页重定向次数过多')


if __name__ == '__main__':
    try:
        print(json.dumps(read_page(sys.argv[1]), ensure_ascii=False))
    except (OSError, ValueError, LookupError, http.client.HTTPException) as error:
        print(json.dumps({'error': str(error)[:180]}, ensure_ascii=False))
