Write `audio.js`. Pure Web Audio synthesis.
export class Audio3D:
- constructor(): this.vol={master:.8,sfx:1,ambient:.6}; this.ctx=null. EVERY public method returns silently if ctx is null.
- init(): create AudioContext once (resume if exists). sfx gain and ambient gain -> master -> DynamicsCompressor -> destination. Two ConvolverNodes with generated stereo noise impulses (outdoor 2.8 s decay power 3 with a few discrete early echoes; indoor 1.1 s power 2, denser), each with its own wet gain, fed by a `send` gain, output to sfx. Shared 2 s white noise buffer. Start ambience.
- setVolume(bus,v) bus 'master'|'sfx'|'ambient'. listener(pos,fwd) plain {x,y,z}, up 0,1,0, AudioParams if present else setPosition/setOrientation. setIndoor(k 0..1) smooth wet crossfade.
- private out(pos,ref=6): input GainNode, via PannerNode (HRTF, inverse, refDistance ref, rolloff 1.1) if pos given; to sfx and to send at .35.
- private noise(dest,t,dur,vol,type,f0,f1,q=1): noise burst through a BiquadFilter sweeping f0->f1 exponentially, 2 ms attack, exponential decay, random buffer offset. private tone(dest,t,dur,vol,type,f0,f1).
- shot(): layered, every call randomised by 6%: highpass crack 40 ms, saw sweep 900->90 Hz 120 ms, sine thump 150->38 Hz 220 ms through a WaveShaper soft clip, bandpass tail 500 ms, mechanical click at +70 ms.
- explosion(pos) (ref 14): crack 80 ms; lowpass noise 2400->60 Hz 2.6 s loud with soft clip; sine sub 75->22 Hz 1.6 s; rumble 4.5 s from +150 ms with amplitude wobble; 14 random metallic debris pings (2 inharmonic partials each) between +.5 and +2.4 s; delay everything by distance/343 s using the last listener position.
- ringing(a 0..1): 3800 Hz sine fading 2.5 s; insert a master lowpass that dips to 600 Hz and recovers over 2 s.
- impact(mat,pos) distinct per 'concrete','ground','metal','glass','dirt','water'. step(mat,run) different for water/metal/concrete/dirt, random left/right slight pan. land(); reload(0 latch, 1 rising charge 600 ms, 2 lock clunk); hitmark(); kill(); hurt(); shieldDown(); empty(); ui(); enemyShot(pos); alert(pos) two-tone robotic chirp.
- Ambience into ambient gain: looped lowpass wind with slow LFOs on frequency and gain, quiet 48+72 Hz hum, recurring timer (.4-2.5 s) water drips (1400->700 Hz, 60 ms, random StereoPanner) and occasional distant metal clang or far rumble through the send.
Ramps must target > 0. Stop every source.
