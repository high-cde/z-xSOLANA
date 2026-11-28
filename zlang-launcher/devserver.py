# Server di prova locale: serve /tmp/srv con gli stessi header di CSP del snippet nginx.
import http.server, socketserver, os, re, sys
ROOT='/tmp/srv'; port=int(sys.argv[1]) if len(sys.argv)>1 else 43817
conf=open('/workspace/lsd-launcher/snippet.conf').read()
csp=re.search(r'Content-Security-Policy "([^"]+)"',conf).group(1)
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def end_headers(s):
        s.send_header('Content-Security-Policy',csp); s.send_header('Cache-Control','no-cache'); super().end_headers()
    def log_message(s,*a): pass
H.extensions_map.update({'.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'})
socketserver.TCPServer.allow_reuse_address=True
socketserver.ThreadingTCPServer(('127.0.0.1',port),H).serve_forever()
