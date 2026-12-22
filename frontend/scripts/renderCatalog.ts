// From frontend run ../backend/node_modules/.bin/tsx scripts/renderCatalog.ts
// Optional arguments are catalog IDs. The site only needs the resulting WebPs.
import { mkdir } from 'node:fs/promises';
import * as T from 'three';
import sharp from 'sharp';
import { FURNITURE_CATALOG } from '../src/data/furnitureCatalog';
import { furnitureMesh } from '../src/components/studio/furnitureMesh';
import type { CatalogItem } from '../src/types/roomwise';

const width = 960, height = 640;
const wood = new T.Texture(), cloth = new T.Texture();
const light = new T.Vector3(-.55,.75,.48).normalize();
const background = [246,243,237];
const samples = Array.from({length:24},(_,i) => {
  const radius = 3 * Math.pow(1.15,i);
  return [Math.round(radius*Math.cos(i*2.4)), Math.round(radius*Math.sin(i*2.4)), radius];
});

// Rasterize the studio mesh with a depth buffer, without a WebGL context.
async function render(item: CatalogItem) {
  const object = furnitureMesh({...item, catalogItemId:item.id,position:{x:0,z:0},
    rotationY:0,isResizable:false},wood,cloth);
  const pitch = item.flat ? .87 : item.category === 'bed' ? .5 : item.dimensions.height > 1.5 ? .17 : .32;
  const yaw = item.id.includes('curtain') || item.id === 'wall-print' ? -.18 : -.55;
  object.rotation.set(pitch,yaw,0);
  object.updateMatrixWorld();
  const bounds = new T.Box3().setFromObject(object,true);
  const size = bounds.getSize(new T.Vector3()), center = bounds.getCenter(new T.Vector3());
  const scale = Math.min(width*.85/size.x,height*.8/size.y);
  const depth = new Float32Array(width*height).fill(-Infinity);
  const pixels = Buffer.alloc(width*height*3);
  const shadow = Buffer.alloc(width*height);
  const tint = new T.Color();
  object.traverse(mesh => {
    if (!(mesh instanceof T.Mesh)) return;
    const {position,normal} = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    const normals = new T.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const finish = mesh.material;
    tint.copy(finish.color).convertLinearToSRGB().multiplyScalar(255);
    if (finish.map === wood) tint.multiply(new T.Color(.94,.9,.85));
    if (finish.map === cloth) tint.multiplyScalar(.95);
    const points = Array.from({length:position.count},(_,i) => {
      const point = new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      const n = new T.Vector3().fromBufferAttribute(normal,i).applyNormalMatrix(normals);
      const floorY = -Math.sin(pitch)*(point.z*Math.cos(pitch)-point.y*Math.sin(pitch));
      const value = .71 + .37*Math.max(0,n.dot(light)) + .09*n.y;
      return {x:(point.x-center.x)*scale+width/2, y:(center.y-point.y)*scale+height*.48,
        z:point.z*scale, ground:(center.y-floorY)*scale+height*.48, value};
    });
    const vertex = (i:number) => points[index ? index.getX(i) : i];
    for (let i=0; i<(index?.count ?? points.length); i+=3) {
      const a=vertex(i), b=vertex(i+1), c=vertex(i+2);
      const minX=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)));
      const maxX=Math.min(width-1,Math.floor(Math.max(a.x,b.x,c.x)));
      for (const axis of ['y','ground'] as const) {
        const ay=a[axis], by=b[axis], cy=c[axis];
        const det=(by-cy)*(a.x-c.x)+(c.x-b.x)*(ay-cy);
        if (Math.abs(det)<.001) continue;
        const minY=Math.max(0,Math.ceil(Math.min(ay,by,cy)));
        const maxY=Math.min(height-1,Math.floor(Math.max(ay,by,cy)));
        for(let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++) {
          const u=((by-cy)*(x-c.x)+(c.x-b.x)*(y-cy))/det;
          const v=((cy-ay)*(x-c.x)+(a.x-c.x)*(y-cy))/det;
          const w=1-u-v;
          if (u<0 || v<0 || w<0) continue;
          const p=y*width+x;
          if (axis==='ground') {
            const clearance=u*a.ground+v*b.ground+w*c.ground-y;
            shadow[p]=Math.max(shadow[p],Math.round(38+95*Math.exp(-Math.abs(clearance)/26)));
            continue;
          }
          const z=u*a.z+v*b.z+w*c.z;
          if (z<=depth[p]) continue;
          depth[p]=z;
          const texture = finish.map===wood ? .024*Math.sin(y*.6+z*.22+Math.sin(x*.06))
            : finish.map===cloth ? .024*Math.sin(x*3.5+y*7.7) : 0;
          const shade=u*a.value+v*b.value+w*c.value+texture;
          pixels[p*3]=Math.min(255,tint.r*shade);
          pixels[p*3+1]=Math.min(255,tint.g*shade);
          pixels[p*3+2]=Math.min(255,tint.b*shade);
        }
      }
    }
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  const soft = await sharp(shadow,{raw:{width,height,channels:1}}).blur(17).greyscale().raw().toBuffer();
  for(let p=0;p<depth.length;p++) {
    if (depth[p]===-Infinity) {
      for(let i=0;i<3;i++) pixels[p*3+i]=background[i]-soft[p]*.72;
      continue;
    }
    // Add contact shading in seams and between overlapping components.
    let occlusion=0;
    for (const [dx,dy,r] of samples) {
      const dz=depth[p+dy*width+dx]-depth[p];
      if(dz>r*.75 && dz<r*10) occlusion++;
    }
    for(let i=0;i<3;i++) pixels[p*3+i]*=1-.66*occlusion/samples.length;
  }
  await sharp(pixels,{raw:{width,height,channels:3}}).resize(480,320).webp({quality:91})
    .toFile('public/catalog/'+item.id+'.webp');
}

async function main() {
  sharp.concurrency(1);
  const ids=process.argv.slice(2);
  await mkdir('public/catalog',{recursive:true});
  for (const item of FURNITURE_CATALOG) {
    if (!ids.length || ids.includes(item.id)) await render(item);
  }
}
void main();
