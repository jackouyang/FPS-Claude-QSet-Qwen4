# BLACK HORIZON - shared contract (Three.js r170, ES modules, no build step)
Browser FPS, photoreal abandoned industrial district at dusk just after heavy rain. 100 m x 100 m, x and z in [-50,50], y up, metres, ground at y=0. Low sun from the direction normalize(-0.62,0.26,-0.74) (warm), cool blue-grey ambient.
Imports: `import * as THREE from 'three'`; `import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'`; siblings as './x.js'. No other dependency, no external assets, no network. Everything procedural. Never leave TODOs or placeholders. No allocations in per-frame code (reuse vectors). Compact readable code, few comments.
Material names (object `mats` of MeshStandardMaterial, uv in METRES): concrete, concreteDark, brick, plaster, corrugated (galvanised wall cladding), rust, paintRed, paintBlue, paintYellow, paintGreen, steel, steelDark, dirt, wood, rubber, cloth, glass (transparent), lampOn (emissive warm), lampRed (emissive red).
Collision materials: 'concrete','metal','glass','dirt','water','ground'.
World (physics.js): add({x,y,z,w,h,d,ry,mat,solid}) where x,z = centre, y = BOTTOM; remove(box); ray(o,d,max)->{t,nx,ny,nz,mat,box}|null; floorAt(x,z,y,step,radius); ceilAt(x,z,y); slide(p,radius,height,step).
Flow (physics.js): update(tx,tz); dir(x,z,out); free(x,z).
Audio (audio.js) class Audio3D: init, setVolume, listener, setIndoor, shot, explosion(pos), ringing(a), impact(mat,pos), step(mat,run), land, reload(stage), hitmark, kill, hurt, shieldDown, empty, ui, enemyShot(pos), alert(pos).
FX (fx.js) interface other modules call: fx.sparks(pos,normal,count,power); fx.arc(pos); fx.smokePuff(pos,size); fx.muzzle(pos,dir,color); fx.explosion(pos,scale); fx.bolt(from,to,color).
