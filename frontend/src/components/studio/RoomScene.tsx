'use client';

import { useEffect, useRef } from 'react';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';
import { detailedFurniture } from './furnitureModels';
import type { FurnitureInstance, RoomDimensions, RoomOpening, WallOrientation } from '@/types/roomwise';
import { pickOpeningTarget, type WallTarget } from '@/lib/roomGeometry';

interface SceneProps {
  room: RoomDimensions; items: FurnitureInstance[]; openings: RoomOpening[]; zoom: number;
  selected: string | null; preview: boolean; snap: boolean;
  select: (id: string | null) => void;
  move: (id: string, change: Partial<FurnitureInstance>) => void;
  beginMove: () => void;
  placeOpening?: (target: WallTarget) => void;
}

function grain() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const pixels = context.createImageData(canvas.width,canvas.height);
  for (let row=0;row<canvas.height;row++) {
    for (let column=0;column<canvas.width;column++) {
      const offset=(row*canvas.width+column)*4;
      const grainRow=row+3*Math.sin(column*.013+row*.04)+1.6*Math.sin(column*.021+row*.11);
      const ring=Math.sin(grainRow*.71+Math.sin(grainRow*.23));
      const fiber=Math.sin(grainRow*4.12+column*.02);
      const pore=Math.sin(column*73.41+row*234.3)*Math.cos(row*5.3-column*.57);
      const tone=236-16*Math.pow(Math.abs(ring),10)+6*fiber+7*pore+6*Math.sin(grainRow*.14);
      pixels.data.set([tone,tone-9,tone-20,255],offset);
    }
  }
  context.putImageData(pixels,0,0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function weave() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5f3e9'; ctx.fillRect(0,0,96,96);
  for (let i = 0; i < 96; i += 2) {
    ctx.fillStyle = i % 6 ? '#e8e3d7' : '#d6d0c4'; ctx.fillRect(i,0,1,96);
    ctx.fillStyle = 'rgba(255,255,255,.48)'; ctx.fillRect(0,i,96,1);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(4,4); texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function furnitureMesh(item: FurnitureInstance, wood: T.Texture, cloth: T.Texture) {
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

export default function RoomScene(props: SceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const cameraState = useRef<T.Vector3 | null>(null);
  const highlight = useRef<(id: string | null) => void>(() => {});
  useEffect(() => { highlight.current(props.selected); }, [props.selected]);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const {room,items,openings,zoom} = props;
  useEffect(() => {
    const el = host.current!;
    let renderer: T.WebGLRenderer;
    try { renderer = new T.WebGLRenderer({ antialias:true, alpha:false }); }
    catch { el.style.display='none'; return; }
    el.style.display='block'; el.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=1.08;
    const scene=new T.Scene(); scene.background=new T.Color('#e8e3da');
    const camera=new T.OrthographicCamera(-4,4,4,-4,.01,130);
    const center = new T.Vector3(room.width/2,.55,room.length/2);
    camera.position.copy(center).add(cameraState.current ?? new T.Vector3(7,7,9));
    const controls = new OrbitControls(camera,renderer.domElement);
    controls.target.copy(center); controls.enablePan=false; controls.enableZoom=false; controls.maxPolarAngle=Math.PI*.44; controls.update();
    scene.add(new T.HemisphereLight('#f3f7ff','#b5a89a',1.62));
    const fill=new T.DirectionalLight('#e6efff',.8);
    fill.position.set(-5,4,5);scene.add(fill);
    const sun=new T.DirectionalLight('#fff6e9',2.18);sun.position.set(room.width+5,9,room.length+2);
    sun.target.position.copy(center);scene.add(sun,sun.target);sun.castShadow=true;
    const span=Math.max(room.width,room.length)+1;
    Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span});sun.shadow.mapSize.set(2048,2048);
    sun.shadow.normalBias=.007;sun.shadow.radius=5;sun.shadow.intensity=.86;
    const wood=grain(), cloth=weave();
    function slab(w:number,h:number,d:number,x:number,y:number,z:number,color:string,map:T.Texture|null=null) {
      const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,map,roughness:.85}));
      m.position.set(x,y,z); m.receiveShadow=true;scene.add(m);return m;
    }
    slab(room.width,.13,room.length,center.x,-.075,center.z,'#958674');
    const plankCount=Math.ceil(room.length/.22);
    for(let i=0;i<plankCount;i++){
      const depth=room.length/plankCount;
      const tile = ['tile','terrazzo','marble'].includes(room.floorMaterial ?? '');
      const length = tile ? .7 : 1.65;
      const offset = tile ? 0 : (i%3)*length/3;
      for(let start=-offset;start<room.width;start+=length) {
        const left=Math.max(0,start),right=Math.min(room.width,start+length);
        const tint = new T.Color(room.floorColor ?? (tile ? '#d6cdbf' : '#c5aa88')).multiplyScalar(.94+.08*Math.abs(Math.sin(i*73+start*31)));
        slab(right-left-.004,.02,depth-.004,(right+left)/2,-.01,(i+.5)*depth,'#'+tint.getHexString(),tile?null:wood);
      }
    }
    const walls = new Map<WallOrientation,T.Mesh[]>();
    for(const wall of ['north','south','east','west'] as const){
      const horizontal = wall==='north'||wall==='south';
      const length=horizontal?room.width:room.length;
      const across=wall==='north'?room.length:wall==='east'?room.width:0;
      const pieces:ReturnType<typeof slab>[]=[];
      const segment=(start:number,end:number,base:number,top:number,color:string,depth=.09)=>{
        if(end<=start || top<=base)return;
        const at=(start+end)/2;
        const piece=slab(horizontal?end-start:depth,top-base,horizontal?depth:end-start,horizontal?at:across,(base+top)/2,horizontal?across:at,color);
        pieces.push(piece);
        return piece;
      };
      const color=room.wallColors?.[wall] ?? room.wallColor ?? '#efe8dc';
      let cursor=0;
      for(const op of openings.filter(o=>o.wall===wall).sort((a,b)=>a.offsetFromCorner-b.offsetFromCorner)){
        const start=Math.max(cursor,op.offsetFromCorner),end=Math.min(length,op.offsetFromCorner+op.width);
        segment(cursor,start,0,room.height,color);
        const sill=op.type==='window'?.85:0;
        segment(start,end,0,sill,color);
        const openingTop=Math.min(room.height,sill+(op.height ?? (sill?1.35:2.1)));
        segment(start,end,openingTop,room.height,color);
        if(sill && end>start && openingTop>sill) {
          const trim='#e8e1d5', stile=Math.min(.042,(end-start)/8), middle=(start+end)/2;
          const glass=segment(start,end,sill,openingTop,'#b9d5da',.012);
          if(glass) {
            glass.material.transparent=true;glass.material.opacity=.32;
            glass.material.depthWrite=false;glass.material.roughness=.12;
          }
          segment(start,start+stile,sill,openingTop,trim);
          segment(end-stile,end,sill,openingTop,trim);
          segment(start,end,openingTop-stile,openingTop,trim);
          if(end-start>.9)segment(middle-stile/3,middle+stile/3,sill,openingTop,trim,.062);
          segment(start,end,sill,sill+stile,trim);
          segment(start-.035,end+.035,sill-.038,sill,'#bc9b78',.19);
        }
        cursor=Math.max(cursor,end);
      }
      segment(cursor,length,0,room.height,color);
      for (const piece of [...pieces]) {
        if (piece.position.y === room.height/2) {
          const shape = piece.geometry.parameters;
          const trim = slab(shape.width+.022,.078,shape.depth+.022,piece.position.x,.039,piece.position.z,'#e5dfd2');
          pieces.push(trim);
        }
      }
      walls.set(wall,pieces);
    }
    const groups=items.map(i=>furnitureMesh(i,wood,cloth));scene.add(...groups);
    let outline:T.BoxHelper | undefined;
    const draw=()=>{
      for(const [wall,pieces] of walls){
        const visible=wall==='north'?camera.position.z<center.z:wall==='south'?camera.position.z>center.z:wall==='east'?camera.position.x<center.x:camera.position.x>center.x;
        pieces.forEach(m=>{m.visible=visible;});
      }
      outline?.update();renderer.render(scene,camera);
    };
    const selectOutline=(group?:T.Group)=>{
      if(outline){scene.remove(outline);outline.geometry.dispose();(outline.material as T.Material).dispose();outline=undefined;}
      if(group){outline=new T.BoxHelper(group,0xb56c39);scene.add(outline);}
      draw();
    };
    highlight.current = id => selectOutline(groups.find(g=>g.userData.id===id));
    highlight.current(latest.current.selected);
    const resize=()=>{const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;
      const size=Math.max(room.width,room.length)*.68/zoom*Math.max(1,h/w);
      camera.left=-size*w/h;camera.right=size*w/h;camera.top=size;camera.bottom=-size;camera.updateProjectionMatrix();renderer.setSize(w,h);draw();};
    const observer=new ResizeObserver(resize);observer.observe(el);resize();controls.addEventListener('change',draw);
    const ray=new T.Raycaster();const floor=new T.Plane(new T.Vector3(0,1,0),0);
    const aim=(e:PointerEvent)=>{const r=el.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);};
    let drag:{ group:T.Group; item:FurnitureInstance; offset:T.Vector3; pointer:number; moved:boolean }|undefined;
    let placement: { pointer: number; x: number; y: number } | undefined;
    const down=(e:PointerEvent)=>{
      if (latest.current.placeOpening) {
        placement = e.button === 0 && e.isPrimary ? { pointer:e.pointerId, x:e.clientX, y:e.clientY } : undefined;
        return;
      }
      if(e.button!==0 || drag)return;aim(e);
      const hit=ray.intersectObjects(groups,true)[0];if(!hit)return;
      let obj=hit.object;while(obj.parent && !obj.userData.id)obj=obj.parent;
      const group=obj as T.Group,item=items.find(f=>f.id===group.userData.id);if(!item)return;
      latest.current.select(item.id);selectOutline(group);if(latest.current.preview)return;
      const point=ray.ray.intersectPlane(floor,new T.Vector3());if(!point)return;
      e.stopImmediatePropagation();controls.enabled=false;renderer.domElement.setPointerCapture(e.pointerId);
      drag={group,item,offset:group.position.clone().sub(point),pointer:e.pointerId,moved:false};
    };
    const move=(e:PointerEvent)=>{
      if (placement && Math.hypot(e.clientX-placement.x,e.clientY-placement.y) > 4) placement = undefined;
      if(!drag||e.pointerId!==drag.pointer)return;aim(e);const point=ray.ray.intersectPlane(floor,new T.Vector3());if(!point)return;
      const {item,group}=drag;point.add(drag.offset);
      const c=Math.abs(Math.cos(item.rotationY)),s=Math.abs(Math.sin(item.rotationY));
      const hw=(item.dimensions.width*c+item.dimensions.depth*s)/2,hd=(item.dimensions.depth*c+item.dimensions.width*s)/2;
      const snap=(v:number)=>latest.current.snap?Math.round(v*10)/10:v;
      group.position.x=T.MathUtils.clamp(snap(point.x),hw,Math.max(hw,room.width-hw));
      group.position.z=T.MathUtils.clamp(snap(point.z),hd,Math.max(hd,room.length-hd));
      drag.moved=true;draw();
    };
    const up=(e:PointerEvent)=>{
      if (placement?.pointer === e.pointerId) {
        const click = Math.hypot(e.clientX-placement.x,e.clientY-placement.y) <= 4;
        placement = undefined;
        if (click && e.type === 'pointerup' && latest.current.placeOpening) {
          aim(e);
          const target = pickOpeningTarget(ray, walls, room);
          if (target) latest.current.placeOpening(target);
        }
        return;
      }
      if(!drag||e.pointerId!==drag.pointer)return;const {item,group,moved}=drag;drag=undefined;controls.enabled=true;
      if(e.type==='pointerup' && moved){latest.current.beginMove();latest.current.move(item.id,{position:{x:group.position.x,z:group.position.z}});}
      else {group.position.set(item.position.x,item.elevation??0,item.position.z);draw();}
    };
    const canvas=renderer.domElement;canvas.addEventListener('pointerdown',down,true);canvas.addEventListener('pointermove',move);
    canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
    return ()=>{highlight.current=()=>{};cameraState.current=camera.position.clone().sub(center);observer.disconnect();controls.dispose();
      scene.traverse(obj=>{if(obj instanceof T.Mesh||obj instanceof T.LineSegments){obj.geometry.dispose();obj.material.dispose();}});
      wood.dispose();cloth.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();};
  },[room,items,openings,zoom]);
  return <div ref={host} aria-label="Interactive 3D room" className="absolute inset-0 touch-none"
    style={{cursor: props.placeOpening ? 'crosshair' : 'grab'}} />;
}

