'use client';

import { useEffect, useRef } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { disposeMeshes, syncFurniture } from './furnitureMesh';
import type { FurnitureInstance, RoomDimensions, RoomOpening, WallOrientation } from '@/types/roomwise';
import { pickOpeningTarget, type WallTarget } from '@/lib/roomGeometry';
import { placementError } from '@/lib/placement';
import { useRoomStore } from '@/store/roomStore';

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

export default function RoomScene(props: SceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const cameraState = useRef<T.Vector3 | null>(null);
  const refresh = useRef<() => void>(() => {});
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const {room,openings} = props;
  useEffect(() => {
    const el = host.current!;
    let renderer: T.WebGLRenderer;
    try { renderer = new T.WebGLRenderer({ antialias:true, alpha:false }); }
    catch { el.style.display='none'; return; }
    el.style.display='block'; el.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=1.08;
    const scene=new T.Scene();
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
    Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span});
    const shadowSize = Math.max(el.clientWidth,el.clientHeight) * renderer.getPixelRatio() <= 1024 ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize,shadowSize);
    sun.shadow.normalBias=.007;sun.shadow.radius=5;sun.shadow.intensity=.86;
    const wood=grain(), cloth=weave();
    function slab(w:number,h:number,d:number,x:number,y:number,z:number,color:string,map:T.Texture|null=null) {
      const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,map,roughness:.85}));
      m.position.set(x,y,z); m.receiveShadow=true;scene.add(m);return m;
    }
    slab(room.width,.13,room.length,center.x,-.075,center.z,'#958674');
    const plankCount=Math.ceil(room.length/.22);
    const tile = ['tile','terrazzo','marble'].includes(room.floorMaterial ?? '');
    const length = tile ? .7 : 1.65;
    const boards = new T.InstancedMesh(
      new T.BoxGeometry(1,1,1),
      new T.MeshStandardMaterial({map:tile ? null : wood,roughness:.85}),
      plankCount * (Math.ceil(room.width/length) + 1)
    );
    const transform = new T.Matrix4();
    let board = 0;
    for(let i=0;i<plankCount;i++){
      const depth=room.length/plankCount;
      const offset = tile ? 0 : (i%3)*length/3;
      for(let start=-offset;start<room.width;start+=length) {
        const left=Math.max(0,start),right=Math.min(room.width,start+length);
        const tint = new T.Color(room.floorColor ?? (tile ? '#d6cdbf' : '#c5aa88')).multiplyScalar(.94+.08*Math.abs(Math.sin(i*73+start*31)));
        if (right-left <= .004) continue;
        transform.makeScale(right-left-.004,.02,depth-.004).setPosition((right+left)/2,-.01,(i+.5)*depth);
        boards.setMatrixAt(board,transform);
        boards.setColorAt(board++,tint);
      }
    }
    boards.count = board;
    boards.receiveShadow = true;
    scene.add(boards);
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
    let items = latest.current.items;
    let models = syncFurniture(scene, new Map(), items, wood, cloth);
    let groups = Array.from(models.values(), entry => entry.group);
    let zoom = latest.current.zoom;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    let outline:T.BoxHelper | undefined;
    let frame: number | undefined;
    const render=()=>{
      frame = undefined;
      for(const [wall,pieces] of walls){
        const visible=wall==='north'?camera.position.z<center.z:wall==='south'?camera.position.z>center.z:wall==='east'?camera.position.x<center.x:camera.position.x>center.x;
        pieces.forEach(m=>{m.visible=visible;});
      }
      renderer.render(scene,camera);
    };
    const draw=()=>{
      if (frame === undefined) frame = requestAnimationFrame(render);
    };
    const movedFurniture=()=>{
      outline?.update();
      renderer.shadowMap.needsUpdate = true;
      draw();
    };
    const updateBackdrop=()=>{
      scene.background=new T.Color(document.documentElement.dataset.theme==='dark'?'#292927':'#e8e3da');
      draw();
    };
    const themeObserver=new MutationObserver(updateBackdrop);
    themeObserver.observe(document.documentElement,{attributeFilter:['data-theme']});
    updateBackdrop();
    const selectOutline=(group?:T.Group)=>{
      if(outline){scene.remove(outline);outline.geometry.dispose();(outline.material as T.Material).dispose();outline=undefined;}
      if(group){outline=new T.BoxHelper(group,0xb56c39);scene.add(outline);}
      draw();
    };
    let selected = latest.current.selected;
    selectOutline(selected ? models.get(selected)?.group : undefined);
    const resize=()=>{const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;
      const size=Math.max(room.width,room.length)*.68/zoom*Math.max(1,h/w);
      camera.left=-size*w/h;camera.right=size*w/h;camera.top=size;camera.bottom=-size;camera.updateProjectionMatrix();
      if (canvas.clientWidth !== w || canvas.clientHeight !== h) renderer.setSize(w,h);
      draw();};
    const canvas=renderer.domElement;
    refresh.current = () => {
      const next = latest.current;
      if (zoom !== next.zoom) {
        zoom = next.zoom;
        resize();
      }
      const changed = items !== next.items;
      if (changed) {
        items = next.items;
        models = syncFurniture(scene, models, items, wood, cloth);
        groups = Array.from(models.values(), entry => entry.group);
        renderer.shadowMap.needsUpdate = true;
      }
      if (changed || selected !== next.selected) {
        selected = next.selected;
        selectOutline(selected ? models.get(selected)?.group : undefined);
      }
    };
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
      latest.current.select(item.id);if(latest.current.preview)return;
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
      const position = {
        x: T.MathUtils.clamp(snap(point.x),hw,Math.max(hw,room.width-hw)),
        z: T.MathUtils.clamp(snap(point.z),hd,Math.max(hd,room.length-hd)),
      };
      const state = useRoomStore.getState();
      const candidate = {...item, position, elevation: item.supportId ? 0 : item.elevation};
      const message = placementError(candidate, state) ?? null;
      if (message !== state.placementMessage) useRoomStore.setState({placementMessage: message});
      if (message) return;
      group.position.set(position.x, candidate.elevation ?? 0, position.z);
      for (const entry of models.values()) {
        if (entry.item.supportId === item.id) {
          entry.group.position.set(position.x, item.dimensions.height, position.z);
        }
      }
      drag.moved=true;movedFurniture();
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
      if(e.type==='pointerup' && moved){
        latest.current.beginMove();
        latest.current.move(item.id,{position:{x:group.position.x,z:group.position.z}});
      }
      const saved = useRoomStore.getState().furniture.find(f => f.id === item.id) ?? item;
      group.position.set(saved.position.x,saved.elevation??0,saved.position.z);
      for (const entry of models.values()) {
        if (entry.item.supportId === item.id) {
          entry.group.position.set(saved.position.x, saved.dimensions.height, saved.position.z);
        }
      }
      movedFurniture();
    };
    canvas.addEventListener('pointerdown',down,true);canvas.addEventListener('pointermove',move);
    canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
    return ()=>{themeObserver.disconnect();refresh.current=()=>{};cameraState.current=camera.position.clone().sub(center);observer.disconnect();controls.dispose();
      if (frame !== undefined) cancelAnimationFrame(frame);
      disposeMeshes(scene);
      boards.dispose();
      sun.shadow.dispose();
      wood.dispose();cloth.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();};
  },[room,openings]);
  useEffect(() => { refresh.current(); }, [props.items, props.zoom, props.selected]);
  return <div ref={host} aria-label="Interactive 3D room" className="absolute inset-0 touch-none"
    style={{cursor: props.placeOpening ? 'crosshair' : 'grab'}} />;
}

