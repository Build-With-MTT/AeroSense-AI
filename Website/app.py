"""AeroSense • run with standard Python, no package installation required."""
import csv, json, sys, math, struct, statistics as st, webbrowser, os
from datetime import date, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs
from pathlib import Path
from types import SimpleNamespace
from functools import partial

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'study'
sys.path.insert(0, str(ROOT / 'site'))
from outlook import rolling

def read(name):
    with (DATA/name).open(encoding='utf-8') as f:
        yield from csv.DictReader(f)

weights = json.loads((DATA/'models.json').read_text())
cities, readings, limits = {}, {}, {}
fields = ['pm25','temperature','humidity','wind_speed','rain']
for row in read('pm25_weather_merged.csv'):
    gid = int(row['geonameid'])
    if gid not in cities:
        cities[gid] = SimpleNamespace(geonameid=gid, city=row['city'], latitude=float(row['latitude']),longitude=float(row['longitude']))
        readings[gid] = {}
    readings[gid][row['date']] = [float(row[k]) for k in fields]

def season(day):
    return int(day[5:7])%12//3

for gid, data in readings.items():
    cities[gid].mean = st.mean(v[0] for v in data.values())
    for n in range(4):
        q = st.quantiles([v[0] for d,v in data.items() if d<'2024-04-19' and season(d)==n],n=4,method='inclusive')
        limits[gid,n] = q[0]-1.5*(q[2]-q[0]), q[2]+1.5*(q[2]-q[0])

start, end = '2018-10-01','2026-08-30'
all_pm = [v[0] for data in readings.values() for v in data.values()]
def flagged(gid,d,pm):
    lo,hi=limits[gid,season(d)]
    return pm<lo or pm>hi
overview = dict(start=start,end=end,locations=len(cities),mean=st.mean(all_pm),records=len(all_pm),
                flags=sum(flagged(g,d,v[0]) for g,a in readings.items() for d,v in a.items()))

def study(gid, first, last):
    a,b = map(date.fromisoformat,(first,last))
    if not start<=first<=last<=end: raise ValueError
    rows, values = [], []
    for i in range((b-a).days+1):
        d = (a+timedelta(days=i)).isoformat()
        v = readings[gid].get(d)
        lo,hi = limits[gid,season(d)]
        if v: values.append(v)
        rows.append([d,v[0] if v else None,lo,hi,flagged(gid,d,v[0]) if v else None,*(v[1:] if v else [None]*4)])
    stats = {}
    for k,x in zip(fields,zip(*values)):
        try: corr = st.correlation([v[0] for v in values],x)
        except st.StatisticsError: corr = None
        stats[k]=dict(count=len(x),mean=st.mean(x),median=st.median(x),minimum=min(x),maximum=max(x),
                      span=max(x)-min(x),variance=st.variance(x) if len(x)>1 else None,
                      std=st.stdev(x) if len(x)>1 else None,correlation=corr)
    return dict(data=dict(data=rows,columns=['date','pm25','lower','upper','flag',*fields[1:]]),
                stats=stats,missing=len(rows)-len(values),flags=sum(bool(r[4]) for r in rows) if values else None,
                assessed=len(values),weather=True)

def f32(x):
    return struct.unpack('f',struct.pack('f',x))[0]

def predict(c,t,h,w):
    if w is None:
        x=[c.latitude,c.longitude,t.month,t.weekday(),h[-1],h[-2],h[-3],h[0],sum(h)/7]
        b,*coeff=weights['linear']
        return max(0,b+sum(a*y for a,y in zip(x,coeff)))
    theta=2*math.pi*t.timetuple().tm_yday/365.25
    x=list(map(f32,[c.latitude,c.longitude,t.month,math.sin(theta),math.cos(theta),
        math.sin(2*theta),math.cos(2*theta),*reversed(h),sum(h)/7,st.pstdev(h),sum(h[-3:])/3,
        h[-1]-h[-2],h[-1]-h[0],*(w[k] for k in fields[1:])]))
    y=weights['base']
    for left,right,feature,value in weights['trees']:
        i=0
        while left[i]>=0:
            i=left[i] if x[feature[i]]<value[i] else right[i]
        y=f32(y+value[i])
    return max(0,y)

def forecast(c,origin,history,w):
    h=list(history)
    for i in range(1,16):
        day=date.fromisoformat(origin)+timedelta(days=i)
        y=predict(c,day,h[-7:],w)
        h.append(y)
        yield dict(date=day.isoformat(),pm25=round(y,2),method='XGBoost + Weather' if w else 'Linear Regression')

def response(path,q):
    if path=='/cities': return [vars(c) for c in sorted(cities.values(),key=lambda c:c.city)]
    if path=='/api/overview': return overview
    gid=int(path.split('/')[-1])
    c=cities[gid]
    if path.startswith('/api/study/'): return study(gid,q.get('first',start),q.get('last',end))
    mode=q.get('mode','weather')
    if path.startswith('/api/outlook/'):
        return rolling(gid,c,mode,lambda *args:list(forecast(c,*args)),q.get('refresh')=='true')
    if path.startswith('/api/models/'):
        name='Linear Regression' if mode=='linear' else 'XGBoost + Weather'
        score=next(r for r in read('metrics.csv') if r['model']==name and r['split']=='test')
        pairs=[[r['date'],float(r['pm25']),float(r[name])] for r in read('predictions.csv') if int(r['geonameid'])==gid]
        return dict(score=score,pairs=pairs)
    raise ValueError

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml"}
    def do_GET(self):
        url=urlsplit(self.path)
        if url.path=='/': self.path='/index.html'
        elif url.path.startswith('/web/') and not url.path.endswith('.py'):
            self.path=self.path[4:]
        elif url.path.startswith('/api/') or url.path=='/cities':
            try:
                result=response(url.path,{k:v[0] for k,v in parse_qs(url.query).items()})
                output=json.dumps(result,allow_nan=False,separators=(',',':')).encode()
            except (ValueError,KeyError,IndexError):
                self.send_error(400)
                return
            self.send_response(200)
            self.send_header('Content-Type','application/json')
            self.send_header('Content-Length',str(len(output)))
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            self.wfile.write(output)
            return
        else:
            self.send_error(404)
            return
        super().do_GET()
    def list_directory(self):
        self.send_error(404)
    def log_message(self,*args): pass

if __name__=='__main__':
    port=int(os.getenv('PORT','8000'))
    handler=partial(Handler,directory=str(ROOT/'site'))
    addr='0.0.0.0' if 'PORT' in os.environ else '127.0.0.1'
    try: server=ThreadingHTTPServer((addr,port),handler)
    except OSError:
        if 'PORT' in os.environ: raise
        server=ThreadingHTTPServer((addr,0),handler)
    url=f'http://127.0.0.1:{server.server_port}/'
    print('AeroSense running at',url,' - Ctrl+C to stop',flush=True)
    if addr=='127.0.0.1' and '--no-browser' not in sys.argv: webbrowser.open(url)
    try: server.serve_forever()
    except KeyboardInterrupt: server.server_close()
