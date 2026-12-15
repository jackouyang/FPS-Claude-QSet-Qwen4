Write `physics.js` (no imports).
export class World: boxes=[].
- add({x,y,z,w,h,d,ry=0,mat='concrete',solid=true}): (x,z) centre, y BOTTOM, w along local X, d along local Z, ry about +Y in three.js convention: world = centre + (lx*c+lz*s, -lx*s+lz*c), c=cos ry, s=sin ry. Store c,s and r=hypot(w,d)/2. Return stored box. remove(box).
- ray(o,d,max): nearest {t,nx,ny,nz,mat,box}|null; slab test in box local space (rotate normal back), plus ground y=0 (mat 'ground', box null, normal up). Ignore boxes containing the origin. Reject early when the box centre is further than r from the 2D ray segment. No NaN for zero direction components.
- floorAt(x,z,y,step=.45,radius=.2): highest surface not above y+step: 0 or top of any solid box whose footprint expanded by radius contains the point.
- ceilAt(x,z,y): lowest solid box bottom >= y over that point, else Infinity.
- slide(p,radius,height,step=.45): p={x,y,z} feet. For solid boxes with box.y<p.y+height && box.y+box.h>p.y+step push the circle out of the rotated rectangle; if the centre is inside push out the nearest side. 3 iterations. Mutates p, returns true if pushed.
export class Flow (1 m grid, half=50):
- constructor(world,half): n=2*half; blocked Uint8Array: solid boxes with box.y<1.2 && box.y+box.h>.5, footprint expanded by .55 contains the cell centre, or outer border cells.
- update(tx,tz): BFS from the target cell, 8 neighbours, no corner cutting, Int16 dist (-1 unreached), preallocated Int32Array queue. If the target is blocked start from the nearest free cell.
- dir(x,z,out): out.x,out.z = normalised direction to the best lower-distance neighbour (no corner cutting), else 0; returns the distance of the current cell. free(x,z): not blocked and reached.
