import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';
import type { FurnitureInstance } from '@/types/roomwise';
import { detailedFurniture } from './furnitureModels';

export function disposeMeshes(root: T.Object3D) {
  root.traverse(obj => {
    if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
      obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) material.dispose();
    }
  });
}

// Keep geometry and shared textures alive across moves, rotations and undo.
export function syncFurniture(scene: T.Scene, previous: Map<string, {item: FurnitureInstance; group: T.Group}>,
  items: FurnitureInstance[], wood: T.Texture, cloth: T.Texture) {
  const next = new Map<string, {item: FurnitureInstance; group: T.Group}>();
  for (const item of items) {
    const entry = previous.get(item.id);
    const old = entry?.item;
    let group: T.Group;
    if (entry && old && old.catalogItemId === item.catalogItemId && old.color === item.color &&
        old.category === item.category && old.dimensions.width === item.dimensions.width &&
        old.dimensions.height === item.dimensions.height && old.dimensions.depth === item.dimensions.depth) {
      group = entry.group;
      group.position.set(item.position.x, item.elevation ?? 0, item.position.z);
      group.rotation.y = -item.rotationY;
    } else {
      group = furnitureMesh(item, wood, cloth);
      scene.add(group);
    }
    next.set(item.id, {item, group});
  }
  for (const [id, {group}] of previous) {
    if (next.get(id)?.group !== group) {
      scene.remove(group);
      disposeMeshes(group);
    }
  }
  return next;
}

export function furnitureMesh(item: FurnitureInstance, wood: T.Texture, cloth: T.Texture) {
  const group = new T.Group();
  const template = FURNITURE_CATALOG.find(c => c.id === item.catalogItemId);
  const { width:w, height:h, depth:d } = template?.dimensions ?? item.dimensions;
  const add = (geometry: T.BufferGeometry, color: string, x:number,y:number,z:number, material = '') => {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, map: material === 'wood' ? wood : material === 'fabric' ? cloth : null,
      roughness: material === 'metal' ? 0.28 : 0.8, metalness: material === 'metal' ? 0.72 : 0 }));
    mesh.position.set(x,y,z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  const box = (a:number,b:number,c:number,color:string,x:number,y:number,z:number,material='') =>
    add(new RoundedBoxGeometry(a,b,c,2,Math.min(a,b,c)*0.13),color,x,y,z,material);
  const palette = { wood:'#bb9570', fabric:'#e3d9c7', accent:'#859485', trim:'#fff4df', leaf:'#617750', wall:'#ede6da',
    floor:'#ccb797', glass:'#bdcfd0', lamp:'#f6deb1', metal:'#796d59' };
  const color = item.color ?? template?.defaultColor ?? '#c6ae92';
  const detailed = template && detailedFurniture(template,color,wood,cloth);
  if (detailed) {
    group.add(detailed);
  } else if (item.category === 'bed') {
    for (const side of [-1,1]) for (const end of [-1,1]) {
      add(new T.CylinderGeometry(.045,.032,.21,12),'#765840',side*w*.40,.105,end*d*.42,'wood');
    }
    box(w,.21,d,'#a08566',0,.27,0,'wood');
    box(w-.05,.27,d-.04,'#fffaeb',0,.49,.015,'fabric');
    box(w+.06,h*.94,.12,'#ab9a86',0,h*.62,-d*.48,'fabric');
    // Individually padded vertical channels give the upholstered back a soft silhouette.
    const channels = Math.ceil(w/.22);
    for (let i=0;i<channels;i++) {
      box(w/channels-.009,h*.83,.075,'#b4a38e',(i+.5)*w/channels-w/2,h*.69,-d*.438,'fabric');
    }
    const fabric = (start:number, end:number, tint:string, raised:number) => {
      const blanket = new T.PlaneGeometry(w+.12,end-start,68,48);
      blanket.rotateX(-Math.PI/2);
      const vertices=blanket.attributes.position;
      for (let index=0;index<vertices.count;index++) {
        const across=vertices.getX(index), along=vertices.getZ(index)+(start+end)/2;
        const edge=Math.max(0,(Math.abs(across)-w*.43)/(.07*w+.06));
        const foot=Math.max(0,(along-d*.44)/(.06*d+.035));
        const crease=Math.sin(across*23+along*5+Math.sin(across*11));
        const fold=.012*crease+.004*Math.sin(across*47-along*7)+.005*Math.cos(along*19+across*4);
        const roll=.021*Math.exp(-Math.pow((along-start-.035)/.033,2));
        const level=.671+raised+fold*(.52+edge+foot*.4)+roll-.197*edge**2-.157*foot**2;
        vertices.setXYZ(index,across,level,along);
      }
      blanket.computeVertexNormals();
      const sheet=add(blanket,tint,0,0,0,'fabric');
      sheet.material.side=T.DoubleSide;
    };
    fabric(-d*.196,d*.5+.035,'#f7f1e5',0);
    const throwColor=color.toLowerCase()==='#cbbba7'?'#748579':color;
    fabric(d*.217,d*.414,throwColor,.019);
    for (const side of w < 1.3 ? [0] : [-1,1]) {
      const pillow=box(w*(side===0?.77:.455),.186,.405,'#fff9eb',side*w*.235,.696,-d*.296,'fabric');
      const vertices=pillow.geometry.attributes.position;
      for(let index=0;index<vertices.count;index++) {
        const across=vertices.getX(index), along=vertices.getZ(index);
        const swell=Math.cos(across*Math.PI/(w*(side===0?.77:.455)))*Math.cos(along*Math.PI/.405);
        vertices.setY(index,vertices.getY(index)*(.62+.65*swell)+.004*Math.sin(51*across));
      }
      pillow.geometry.computeVertexNormals();
      pillow.rotation.set(.21,side*.045,side*.028);
    }
  } else if (template?.flat) {
    box(w,.018,d,'#8b796c',0,.01,0,'fabric');
    box(w-.025,.012,d-.025,color,0,.025,0,'fabric');
    for(const inset of [.06,.1]) {
      for(const sign of [-1,1]) {
        box(.012,.006,d-2*inset,'#aea18d',sign*(w/2-inset),.034,0);
        box(w-2*inset,.006,.012,'#aea18d',0,.034,sign*(d/2-inset));
      }
    }
  } else if (item.catalogItemId === 'ceramic-vase') {
    const profile = [[0,0],[.065,0],[.105,.075],[.11,.16],[.09,.22],[.046,.27],[.045,.33],[.053,.35],[.038,.35],[.033,.30]];
    add(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),40),color,0,0,0);
  } else if (item.catalogItemId === 'wall-print') {
    box(w,h,d,'#75523b',0,h/2,0,'wood'); box(w*.91,h*.88,.01,'#f6e9cd',0,h/2,.024);
    for(let i=0;i<3;i++) {
      const hill = add(new T.SphereGeometry(1,32,16),['#a8b09a','#738e7d','#405f55'][i],(i-1)*.11,.23-i*.035,.04+i*.004);
      hill.scale.set(.22,.08,.008);
    }
  } else {
    for (const b of template?.boxes ?? [{ bx:0,by:h/2,bz:0,bw:w,bh:h,bd:d,material:'wood' as const }]) {
      const tint = b.color ?? (['fabric','wood'].includes(b.material) ? color : palette[b.material]);
      if (b.material === 'leaf' || (item.category === 'bed' && b.material === 'trim')) {
        const mesh = add(new T.SphereGeometry(1,24,14),tint,b.bx,b.by,b.bz); mesh.scale.set(b.bw/2,b.bh/2,b.bd/2);
      } else if (b.material === 'lamp' || (item.category === 'lighting' && b.bw < .1)) {
        add(new T.CylinderGeometry(b.bw*.35,b.bw*.5,b.bh,32),tint,b.bx,b.by,b.bz,b.material);
      } else box(b.bw,b.bh,b.bd,tint,b.bx,b.by,b.bz,b.material);
    }
  }
  group.scale.set(item.dimensions.width/w,item.dimensions.height/h,item.dimensions.depth/d);
  group.position.set(item.position.x,item.elevation ?? 0,item.position.z);
  group.rotation.y = -item.rotationY; group.userData.id = item.id;
  return group;
}
