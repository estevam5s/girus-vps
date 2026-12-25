# Liga um bash a um terminal de verdade. Entrada: 1 byte de tipo ('d' dados, 'r' tamanho), 4 bytes de tamanho, conteúdo.
import fcntl, os, pty, select, signal, struct, sys, termios
pid, fd = pty.fork()
if pid == 0:
    os.chdir('/root/lab'); os.execvp('bash', ['bash'])
sys.stderr.write(str(pid)); sys.stderr.flush(); os.close(2)
buf = b''
while True:
    try: r, _, _ = select.select([fd, 0], [], [])
    except InterruptedError: continue
    if fd in r:
        try: d = os.read(fd, 65536)
        except OSError: break
        if not d: break
        os.write(1, d)
    if 0 in r:
        d = os.read(0, 65536)
        if not d: break
        buf += d
        while len(buf) >= 5:
            n = struct.unpack('>I', buf[1:5])[0]
            if len(buf) < 5 + n: break
            t, c, buf = buf[:1], buf[5:5 + n], buf[5 + n:]
            if t == b'r': fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', *struct.unpack('>HH', c), 0, 0))
            else:
                while c: c = c[os.write(fd, c):]
try: os.killpg(pid, signal.SIGHUP)
except OSError: pass
