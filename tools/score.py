"""Render the two original scores and foley. Offline only, Python + numpy + scipy + FFmpeg."""
from pathlib import Path
import subprocess, sys
import numpy as np
from scipy import signal
from scipy.io.wavfile import write

out=Path('public/audio')
demo=Path('.handover/phase-05')
for folder in (out,demo): folder.mkdir(parents=True,exist_ok=True)
sr=32000
rng=np.random.default_rng(251226)
def time(seconds): return np.arange(round(sr*seconds))/sr
def noise(t): return rng.normal(size=len(t))
def band(x,lo,hi): return signal.sosfilt(signal.butter(2,[lo,hi],fs=sr,btype='band',output='sos'),x)
def wav(path,x): write(path,sr,np.int16(32767*np.clip(x,-1,1)))

# Four eight-bar phrases. Each voicing gives the bass and three inner notes.
chords={
 'C':[36,52,55,62],'G':[35,50,55,59],'a':[33,48,55,60],
 'F':[29,48,52,57],'d':[38,53,57,60],'e':[40,52,55,59],
 'S':[31,48,55,62],'D':[38,50,54,60],'B':[34,50,53,60],
 'A':[33,49,55,60],'E':[32,47,52,62],'H':[31,50,53,59]}
snow=[
 ('C','72 76 79'),('G','74 71'),('a','72 76 74 72'),('F','69 67'),
 ('e','71 74 76'),('d','69 72 77 76'),('S','74 72'),('H','71'),
 ('C','76 79 83 81'),('G','79 74 71'),('a','72 76 81'),('e','79 76'),
 ('F','77 76 72 69'),('C','67 72 74'),('d','77 81 79'),('H','74 71'),
 ('a','76 72 71'),('e','67 71 74 76'),('F','69 72 77'),('C','76 74'),
 ('d','72 69 65'),('D','66 69 74 76'),('S','79 77 74'),('H','71 74'),
 ('C','72 76 79 84'),('G','83 79 74'),('a','81 79 76'),('F','77 72 69'),
 ('d','74 77 76 72'),('S','69 72 74'),('H','71 67'),('C','72')]
words=[
 ('F','69 72'),('C','67 64 62'),('d','65 69 72'),('a','71 69'),
 ('F','64 65 69'),('e','67 71 74'),('d','72 69 65'),('S','67'),
 ('C','64 67 72'),('G','71 74'),('a','76 72 69'),('e','67 64'),
 ('F','69 72 76 77'),('B','74 72 70'),('d','69 65'),('H','67 71'),
 ('a','72 76 79'),('E','76 74 71'),('C','72 79 76'),('D','74 69 66'),
 ('F','69 72 77 81'),('e','79 76 74'),('d','77 76 72'),('S','74 67'),
 ('F','69 72 76'),('C','74 72 67'),('d','65 69 72'),('a','71 69 64'),
 ('F','65 69 72'),('S','74 72'),('H','71 67'),('C','64 60')]

# Felt hammer, two slightly detuned strings, stiff upper partials and dampers.
def piano(m,duration,v,bell=False):
    t=time(duration+1.15)
    f=440*2**((m-69)/12)
    env=(1-np.exp(-t/.005))*np.exp(-np.maximum(t-duration,0)*7)
    x=0
    for i,a in enumerate([1,.49,.24,.119,.067,.035,.012],1):
        ratio=[1,2.012,2.71,4.13,5.41,6.8,8.2][i-1] if bell else i*(1+.00012*i*i)
        phase=2*np.pi*f*ratio*t
        decay=(.55+f/870+.53*(i-1))*(.46 if bell else 1)
        x+=a*(.74+.26*v)**i*np.exp(-decay*t)*(.66*np.sin(phase)+.34*np.sin(phase*1.00094))
    return v*env*(x+.09*band(noise(t),240,2800)*np.exp(-32*t))

def render(name,score,bpm,transpose):
    winter=name=='first-snow'
    beat=60/bpm
    track=np.zeros(round(len(score)*4*beat*sr))
    def place(at,x):
        start=round(at*sr)%len(track)
        n=min(len(x),len(track)-start)
        track[start:start+n]+=x[:n]
        track[:len(x)-n]+=x[n:]
    def hit(at,n,length,velocity,bell=False):
        place(at*beat+rng.uniform(-.016,.016),piano(n+transpose,beat*length,velocity*rng.uniform(.9,1.07),bell))
    for bar,(h,notes) in enumerate(score):
        chord=chords[h]
        start=bar*4
        swell=np.interp(bar,[0,7,13,17,21,25,31],[.74,.85,.94,.72,1.06,.86,.59])
        hit(start,chord[0],3.6,.49*swell)
        patterns=[[1,2,3,2,1,2],[1,3,2,1,2,3],[2,1,3,2,3,1]]
        for i,j in enumerate(patterns[(bar+bar//8)%3]):
            if not winter and i in (2,4):continue
            if bar%8==7 and i>=3:break
            hit(start+[.5,1,1.5,2.5,3,3.5][i],chord[j],1.8,.25*swell*(1 if i%2 else .85))
        if not winter:
            for j,n in enumerate(chord[1:]):
                hit(start+.035*j,n,3,.18*swell)
                t=time(6*beat)
                hz=440*2**((n+transpose-69)/12)
                bow=np.sin(np.pi*t/(beat*6))**2
                # Three chairs with slow, independent intonation drift.
                phase=2*np.pi*hz*t+.3*np.sin(2*np.pi*(4.2+j*.3)*t)
                strings=sum(np.sin(phase*r)+.19*np.sin(phase*r*2)+.08*np.sin(phase*r*3) for r in (.997,1,1.004))
                place((start-1)*beat,.029*swell*bow*strings*(1.35 if 12<=bar<24 else .8))
        pitches=list(map(int,notes.split()))
        times={1:[.05],2:[.02,2.48],3:[.04,1.53,2.94],4:[.06,1.02,1.54,3.03]}[len(pitches)]
        if bar%3==1: times=[t+.41 for t in times]
        for j,(at,n) in enumerate(zip(times,pitches)):
            hold=times[j+1]-at+.32 if j+1<len(times) else 4-at+.23
            hit(start+at,n,hold,(.62 if j==0 else .51)*swell)
            if 16<=bar<24 and j==0:hit(start+at+.03,n-12,hold,.17*swell)
        if winter and bar in [3,10,15,23,28]:hit(start+3.56,chord[2]+36,2.7,.066,True)
    # Circular convolution wraps room tails and sustained notes across the loop.
    t=time(3.2)
    room=band(noise(t),110,3900)*np.exp(-t*2.56)*(1-np.exp(-40*t))
    room*=.28/np.linalg.norm(room)
    for delay,level in ((.021,.11),(.047,.083),(.069,.061)): room[int(delay*sr)]+=level
    room[0]=1
    track=np.fft.irfft(np.fft.rfft(track)*np.fft.rfft(room,len(track)),len(track))
    track=np.tanh(track*.83)
    track*=.85/np.max(abs(track))
    wav(demo/(name+'-preview.wav'),track)
    subprocess.run([sys.argv[1],'-y','-loglevel','error','-i',str(demo/(name+'-preview.wav')),'-b:a','112k',str(out/(name+'.mp3'))],check=True)
    print(name,len(track)/sr,np.std(track),flush=True)
    return track

def effects():
    bank=[]
    for name,duration,lo,hi,pulses,pitch in [
        ('touch',.16,180,940,3,244),('release',.33,280,3000,7,328),
        ('rustle',.49,430,4100,8,0),('flap',.82,200,2700,14,120),
        ('slide',1.24,660,4900,25,0),('open',1.38,100,1400,16,142),
        ('forward',.78,310,4600,16,0),('back',.85,250,3700,12,0),
        ('pen',2.6,1250,5900,47,0),('close',.73,90,1600,9,98)]:
        t=time(duration)
        x=band(noise(t),lo,hi)
        y=band(noise(t),lo*.58,hi*.38)
        u=t/duration
        accents=sum(rng.uniform(.12,.96)*np.exp(-((t-at)/rng.uniform(.004,.046))**2) for at in rng.uniform(0,duration,pulses))
        env=np.sin(np.pi*u)**(.32 if name=='pen' else 1.25)
        if name in ('touch','release'):env*=np.exp(-5*u)
        sound=env*(.15+accents)*(x*(1-u)+y*(.4+u))
        if pitch:
            dt=np.maximum(t-duration*(.72 if name=='close' else .07),0)
            sound+=.32*np.sin(2*np.pi*pitch*dt)*np.exp(-dt*29)*np.minimum(1,dt*500)
        sound*=np.minimum(1,(duration-t)*130)
        bank.append(np.pad(.64*sound/max(abs(sound)),(0,sr*3-len(t))))
    wav(demo/'sound-effects-preview.wav',np.concatenate([np.trim_zeros(x,'b').tolist()+[0]*12000 for x in bank]))
    write(out/'effects.wav',16000,np.int16(signal.resample_poly(np.concatenate(bank),1,2)*32767))
if __name__=='__main__':
    effects()
    a=render('first-snow',snow,72,2)
    b=render('unspoken-words',words,60,2)
    theta=np.clip((time(30)-10)/5,0,1)*np.pi/2
    wav(demo/'crossfade-preview.wav',.76*(a[20*sr:50*sr]*np.cos(theta)+b[np.maximum(0,np.arange(sr*30)-10*sr)]*np.sin(theta)))
