#!/usr/bin/env python3
"""Prova manual do pipeline completo (v2.9): fala pt-BR sintetizada
(Piper, voz pt_BR-faber-medium) alimentando o modelo Vosk pt pequeno
pelo mesmo caminho da pagina: gramatica da janela do roteiro, ganho
adaptativo, blocos e rebaixamento 48k->16k. Nao roda na suite comum
(exige modelo + fala gerada). Uso:
  pip install vosk piper-tts
  baixar vosk-model-small-pt-0.3 e gerar /tmp/fala48.wav (48 kHz mono)
  python3 tests/pipeline-vosk-manual.py
Resultado em 25/12/2026: reconheceu o roteiro do Edson ("aqui o
edson ... reunidos em nome de jesus") em blocos 1024/2048/4096 e no
rebaixamento para 16 kHz; blocos duplicados degradam, mas nao zeram.
"""
import json, math, re, struct, unicodedata, wave, sys
from vosk import Model, KaldiRecognizer
Model_ = Model('/tmp/vosk-model-small-pt-0.3')
SCRIPT = "Aqui é o Edson. Tem gente que ama tanto a igreja que esquece de amar as pessoas. A igreja não é o prédio, a igreja somos nós, reunidos em nome de Jesus."
words = SCRIPT.split()
def norm(w):
    w = unicodedata.normalize('NFD', w.lower())
    w = ''.join(c for c in w if unicodedata.category(c)!='Mn')
    return re.sub(r'[^a-z0-9]','',w)
norms=[norm(w) for w in words]
def grammar(ahead=60):
    seen=[]; 
    for i in range(min(len(words),ahead)):
        cleaned=re.sub(r'[^a-zà-ÿ]','',words[i].lower())
        forms=[cleaned] if cleaned else []
        if norms[i] and re.fullmatch(r'[a-z]+',norms[i]) and norms[i] not in forms: forms.append(norms[i])
        for f in forms:
            if f not in seen: seen.append(f)
    seen.append("[unk]")
    return json.dumps(seen, ensure_ascii=False)
w=wave.open('/tmp/fala48.wav'); n=w.getnframes(); raw=w.readframes(n)
samples=[s/32768.0 for s in struct.unpack('<%dh'%n, raw)]
print('samples',len(samples),'rate',w.getframerate(),'grammar',grammar())
def adaptive_gain(ema):
    if not ema or ema<0.03: return 1
    return max(1,min(3,0.70/ema))
def run(chunk, dup=False, use_grammar=True, gain_on=True):
    g = grammar() if use_grammar else None
    r = KaldiRecognizer(Model_,48000,g) if g else KaldiRecognizer(Model_,48000)
    gain=1.0; ema=0.0; partials=[]; finals=[]
    for i in range(0,len(samples),chunk):
        blk=samples[i:i+chunk]
        peak=max((abs(x) for x in blk),default=0)
        if peak>0.03: ema=max(peak,ema*0.995) if ema else peak
        if gain_on: gain += (adaptive_gain(ema)-gain)*0.05
        data=b''.join(struct.pack('<h',max(-32768,min(32767,int(max(-0.98,min(0.98,x*gain))*32768)))) for x in blk)
        for _ in range(2 if dup else 1):
            if r.AcceptWaveform(data):
                t=json.loads(r.Result()).get('text','')
                if t: finals.append(t)
            else:
                p=json.loads(r.PartialResult()).get('partial','')
                if p and (not partials or partials[-1]!=p): partials.append(p)
    t=json.loads(r.FinalResult()).get('text','')
    if t: finals.append(t)
    return partials,finals
for label,kw in [('1024 simples',dict(chunk=1024)),('2048 simples',dict(chunk=2048)),
                 ('4096 simples',dict(chunk=4096)),('1024 DUPLICADO',dict(chunk=1024,dup=True)),
                 ('2048 DUPLICADO',dict(chunk=2048,dup=True)),
                 ('1024 sem gramatica',dict(chunk=1024,use_grammar=False)),
                 ('1024 sem ganho',dict(chunk=1024,gain_on=False))]:
    p,f=run(**kw)
    print(f"\n== {label}: {len(p)} parciais, finais={f}")
    print('   ultimo parcial:', p[-1] if p else '(nenhum)')

print("\n== downsample 48k->16k (media de 3) chunks 1024@16k")
ds=[sum(samples[i:i+3])/3 for i in range(0,len(samples)-2,3)]
r=KaldiRecognizer(Model_,16000,grammar()); finals=[]; partials=[]
for i in range(0,len(ds),1024):
    blk=ds[i:i+1024]
    data=b''.join(struct.pack('<h',max(-32768,min(32767,int(x*32768)))) for x in blk)
    if r.AcceptWaveform(data):
        t=json.loads(r.Result()).get('text','')
        if t: finals.append(t)
    else:
        p=json.loads(r.PartialResult()).get('partial','')
        if p and (not partials or partials[-1]!=p): partials.append(p)
t=json.loads(r.FinalResult()).get('text','')
if t: finals.append(t)
print(len(partials),'parciais, finais=',finals)
