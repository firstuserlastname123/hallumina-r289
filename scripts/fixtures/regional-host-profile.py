# Bounded read-only host/cgroup observer; no arguments or credentials recorded.
# One-second sampling, six busiest visible processes, maximum four hours.
import pathlib,time,json,os,sys
base=pathlib.Path(sys.argv[1]);assert base.is_absolute() and base.is_dir()
assert not (base/'host-monitor.json').exists(), 'fresh host evidence required'
assert not (base/'stop-monitor').exists()
previous={};rows=[];start=time.monotonic()
while not (base/'stop-monitor').exists() and len(rows)<14400:
 at=time.monotonic();procs={};top=[]
 for p in pathlib.Path('/proc').iterdir():
  if not p.name.isdigit(): continue
  try:
   text=(p/'stat').read_text();end=text.rindex(')');v=text[end+2:].split();cpu=int(v[11])+int(v[12]);name=text[text.index('(')+1:end]
   procs[p.name]=cpu
   if p.name in previous and cpu>previous[p.name]: top.append({'pid':int(p.name),'comm':name,'cpuSeconds':(cpu-previous[p.name])/os.sysconf('SC_CLK_TCK'),'rssBytes':int(v[21])*os.sysconf('SC_PAGE_SIZE'),'schedStat':(p/'schedstat').read_text().strip()})
  except (OSError,ValueError): pass
 def read(p):
  try:return pathlib.Path(p).read_text().strip()
  except OSError:return None
 rows.append({'elapsed':at-start,'wallTime':time.time(),'top':sorted(top,key=lambda x:-x['cpuSeconds'])[:6],'cpuStat':read('/sys/fs/cgroup/cpu.stat'),'pressure':read('/sys/fs/cgroup/cpu.pressure'),'hostCpu':read('/proc/stat').splitlines()[0]})
 previous=procs
 if len(rows)%30==0:(base/'host-monitor.json').write_text(json.dumps(rows))
 time.sleep(max(.05,1-(time.monotonic()-at)))
(base/'host-monitor.json').write_text(json.dumps(rows))
