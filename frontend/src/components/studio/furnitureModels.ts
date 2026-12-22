import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CatalogItem } from '@/types/roomwise';

type Point = [number, number, number];
type Profile = [number, number][];
type Finish = 'wood' | 'cloth' | 'brass' | 'ceramic' | 'leaf' | 'paper';
type Part = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
const up = new T.Vector3(0, 1, 0);
const tau = Math.PI * 2;

// Build in metres, then batch by finish so details like spindles and shade ribs
// can be picked as part of the furniture without adding a draw call per rib.
function workshop(color: string, wood: T.Texture, cloth: T.Texture) {
  const parts: Part[] = [];
  const finishes = new Map<string, T.MeshStandardMaterial>();
  function part(geometry: T.BufferGeometry, finish: Finish, tint: string, at: Point) {
    const key = finish + tint;
    let material = finishes.get(key);
    if (!material) {
      material = new T.MeshStandardMaterial({
        color: tint, map: finish === 'wood' ? wood : finish === 'cloth' ? cloth : null,
        metalness: finish === 'brass' ? .55 : 0,
        roughness: { wood: .55, cloth: .94, brass: .32, ceramic: .38, leaf: .44, paper: .86 }[finish],
        side: finish === 'leaf' || finish === 'paper' ? T.DoubleSide : T.FrontSide,
      });
      finishes.set(key, material);
    }
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(...at);
    parts.push(mesh);
    return mesh;
  }
  function panel(at: Point, size: Point, radius: number, finish: Finish, tint: string) {
    const geometry = new RoundedBoxGeometry(...size, finish === 'wood' ? 2 : 3, radius);
    if (finish === 'wood' && size[1] > size[0]) {
      const uv = geometry.attributes.uv;
      for (let index=0; index<uv.count; index++) uv.setXY(index,uv.getY(index),1-uv.getX(index));
    }
    return part(geometry, finish, tint, at);
  }
  function turned(at: Point, profile: Profile, finish: Finish, tint: string) {
    return part(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 48), finish, tint, at);
  }
  function rail(from: Point, to: Point, bottom: number, top: number, finish: Finish, tint: string) {
    const start = new T.Vector3(...from), end = new T.Vector3(...to);
    const direction = end.clone().sub(start);
    const midpoint = start.lerp(end, .5);
    const mesh = part(new T.CylinderGeometry(top, bottom, direction.length(), 12), finish, tint, [midpoint.x, midpoint.y, midpoint.z]);
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
    return mesh;
  }
  function curve(points: Point[], radius: number, finish: Finish, tint: string, closed = false) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), closed);
    return part(new T.TubeGeometry(path, Math.max(16, points.length * 3), radius, 7, closed), finish, tint, [0, 0, 0]);
  }
  function finishModel(dimensions: CatalogItem['dimensions']) {
    const group = new T.Group();
    for (const material of finishes.values()) {
      const geometries = parts.filter(p => p.material === material).map(p => {
        p.updateMatrix();
        const geometry = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry;
        if (geometry !== p.geometry) p.geometry.dispose();
        return geometry.applyMatrix4(p.matrix);
      });
      const combined = mergeGeometries(geometries)!;
      geometries.forEach(geometry => geometry.dispose());
      const mesh = new T.Mesh(combined, material);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    const bounds = new T.Box3().setFromObject(group);
    const size = bounds.getSize(new T.Vector3()), center = bounds.getCenter(new T.Vector3());
    for (const child of group.children) child.position.set(-center.x, -bounds.min.y, -center.z);
    group.scale.set(dimensions.width / size.x, dimensions.height / size.y, dimensions.depth / size.z);
    return group;
  }
  return { color, part, panel, turned, rail, curve, finishModel };
}
type Workshop = ReturnType<typeof workshop>;

function sofa(m: Workshop, sectional: boolean) {
  const { panel, curve, rail, color } = m;
  const width = sectional ? 2.6 : 2.2, bay = (width - .28) / 3;
  panel([0, .21, 0], [width - .12, .19, .81], .07, 'cloth', color);
  panel([0, .115, 0], [width - .2, .07, .73], .025, 'wood', '#78583f');
  panel([0, .53, -.365], [width - .09, .54, .16], .076, 'cloth', color).rotation.x = -.07;
  for (const side of [-1, 1]) {
    panel([side * (width / 2 - .073), .44, -.008], [.146, .48, .87], .072, 'cloth', color);
    for (const end of [-1, 1]) rail([side*(width/2-.13), 0, end*.33], [side*(width/2-.15), .14, end*.30], .024, .036, 'wood', '#694d39');
  }
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * bay, extended = sectional && i === 2;
    const depth = extended ? 1.34 : .68, z = -.24 + depth/2;
    if (extended) panel([x,.20,z], [bay,.22,depth], .06, 'cloth', color);
    panel([x,.38,z], [bay-.014,.19,depth], .085, 'cloth', color);
    // Welt follows the rounded perimeter of each separate seat cushion.
    const a = bay/2-.016, b = depth/2-.012, r = .063, y = .405;
    const welt: Point[] = [];
    for (let corner = 0; corner < 4; corner++) {
      const sx = [1,-1,-1,1][corner], sz = [1,1,-1,-1][corner];
      for (let step = 0; step <= 4; step++) {
        const angle = (corner + step/4)*Math.PI/2;
        welt.push([x+sx*(a-r)+r*Math.cos(angle), y, z+sz*(b-r)+r*Math.sin(angle)]);
      }
    }
    curve(welt,.004,'cloth',color,true);
    panel([x,.63,-.235], [bay-.012,.43,.20], .095, 'cloth', color).rotation.x = -.15;
  }
  for (const side of [-1,1]) {
    const tint = side < 0 ? '#869578' : '#ac775c';
    // Two fabric faces swell away from a pinched, slightly scalloped seam.
    for (const face of [-1,1]) {
      const geometry = new T.PlaneGeometry(1,1,20,20), positions = geometry.attributes.position;
      for(let i=0;i<positions.count;i++) {
        const u=positions.getX(i)*2, v=positions.getY(i)*2;
        const bulge=Math.pow(Math.max(0,(1-u*u)*(1-v*v)),.65);
        const wrinkle=.004*Math.cos(u*19+v*8)*Math.pow(Math.abs(v),3)*bulge;
        positions.setXYZ(i,face*u*(.17-.012*(1-v*v)),v*(.17-.012*(1-u*u)),face*(.002+.078*bulge+wrinkle));
      }
      geometry.computeVertexNormals();
      const pillow=m.part(geometry,'cloth',tint,[side*(width/2-.34),.601,-.053]);
      pillow.rotation.set(-.25,side*.21,side*-.18);
    }
  }
}

function loungeChair(m: Workshop, spindle: boolean) {
  const walnut = spindle ? m.color : '#946b47';
  for (const s of [-1,1]) {
    m.rail([s*.38,0,.31],[s*.31,.59,.22],.019,.033,'wood',walnut);
    m.rail([s*.36,0,-.35],[s*.31,.76,-.29],.02,.034,'wood',walnut);
    m.curve([[s*.31,.73,-.30],[s*.34,.66,-.16],[s*.34,.60,.10],[s*.31,.59,.27]],.030,'wood',walnut);
    m.rail([s*.32,.30,-.29],[s*.32,.30,.25],.024,.024,'wood',walnut);
  }
  m.panel([0,.325,0],[.68,.085,.62],.04,'wood',walnut);
  const upholstery = spindle ? '#dbccb0' : m.color;
  m.panel([0,.397,.016],[.66,.12,.62],.059,'cloth',upholstery);
  if (!spindle) {
    const back = m.panel([0,.62,-.255],[.64,.46,.125],.06,'cloth',upholstery);
    back.rotation.x = -.22;
  } else {
    const crest: Point[] = [];
    for (let i=-4;i<=4;i++) {
      const x=i*.077, z=-.33+.11*(i/4)**2, y=.84-.104*(i/4)**2;
      m.rail([x*.93,.34,-.235+.08*(i/4)**2],[x,y,z],.012,.014,'wood',walnut);
      crest.push([x,y,z]);
    }
    m.curve(crest,.032,'wood',walnut);
  }
}

function lantern(m: Workshop) {
  const ink = '#41382c';
  const legs: Point[] = [];
  for (let i=0;i<3;i++) {
    const angle=i*tau/3;
    legs.push([.23*Math.cos(angle),0,.23*Math.sin(angle)]);
  }
  for (const foot of legs) m.rail(foot,[0,.55,0],.012,.009,'brass',ink);
  const radius=(t:number)=>.068+.21*Math.pow(Math.sin(Math.PI*t),.72)*(1.12-.3*t);
  const profile: Profile = [];
  for (let i=0;i<=96;i++) {
    const t=i/96;
    profile.push([radius(t)+.003*Math.sin(t*tau*24),.39+1.01*t]);
  }
  m.turned([0,0,0],profile,'paper',m.color);
  for (let i=0;i<=24;i++) {
    const t=i/24;
    const ring=m.part(new T.TorusGeometry(radius(t),.0027,5,56),'wood','#b8a68c',[0,.39+1.01*t,0]);
    ring.rotation.x=Math.PI/2;
  }
}

function pedestalTable(m: Workshop) {
  const stone=m.color;
  // A softly undercut stone edge above a turned, fluted oak drum.
  m.turned([0,0,0],[[0,0],[.22,0],[.245,.023],[.245,.355],[.22,.38],[0,.38]],'wood','#977451');
  for(let i=0;i<32;i++){
    const angle=i*tau/32, x=.244*Math.cos(angle), z=.244*Math.sin(angle);
    m.rail([x,.023,z],[x,.355,z],.012,.012,'wood','#ab8861');
  }
  const top=m.turned([0,0,0],[[0,.357],[.423,.357],[.459,.37],[.475,.394],[.475,.408],[.467,.42],[0,.42]],'ceramic',stone);
  // Object-space veining continues across the bevel and scales with the slab.
  top.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 stonePoint;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nstonePoint = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 stonePoint;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 p = stonePoint.xz;
        float grain = p.x * 17.0 + p.y * 8.5 + sin(p.y*12.0+p.x*3.0) + .25*sin(p.y*41.0+p.x*13.0);
        float band = abs(sin(grain));
        float vein = 1.0-smoothstep(.015,.09,band);
        float halo = 1.0-smoothstep(.055,.45,band);
        diffuseColor.rgb *= 1.0 - .22*vein - .065*halo - .022*sin(grain*.6);
      `);
  };
}

function blossomVase(m: Workshop) {
  m.turned([0,0,0],[[0,0],[.105,0],[.113,.017],[.12,.047],[.154,.12],[.168,.20],[.154,.265],[.106,.322],[.068,.343],[.057,.40],[.064,.411],[.063,.42],[.049,.42],[.046,.375]],'ceramic',m.color);
  for (let branch=0;branch<7;branch++) {
    const angle=branch*2.4, length=.16+.13*Math.abs(Math.sin(branch*7));
    const dx=Math.cos(angle), dz=Math.sin(angle), top=.66+.23*Math.abs(Math.cos(branch*3.9));
    m.curve([[0,.36,0],[dx*.035,.49,dz*.035],[dx*length*.57,top-.09,dz*length*.57],[dx*length,top,dz*length]],.0042,'wood','#664731');
    for (let bud=0;bud<3;bud++) {
      const fraction=.50+bud*.24, shift=(bud%2 ? -.038 : .036);
      const x=dx*length*fraction-dz*shift, z=dz*length*fraction+dx*shift, y=top-(1-fraction)*.23;
      m.rail([dx*length*fraction,y-.024,dz*length*fraction],[x,y,z],.003,.0018,'wood','#70533a');
      for(let petal=0;petal<5;petal++) {
        const a=angle+petal*tau/5;
        const bloom=m.part(new T.SphereGeometry(1,10,7),'paper',bud===2?'#ead1bc':'#fff0dd',[x+.011*Math.cos(a),y+.016,z+.011*Math.sin(a)]);
        bloom.scale.set(.011,.025,.010);
        bloom.rotation.set(.52*Math.sin(a),0,-.52*Math.cos(a));
      }
    }
  }
}

function shadedLamp(m: Workshop, table: boolean) {
  const brass='#997749';
  if(table) {
    m.turned([0,0,0],[[0,0],[.074,0],[.078,.016],[.058,.026],[.087,.070],[.093,.121],[.074,.18],[.044,.204],[.033,.226],[.035,.24],[0,.24]],'ceramic',m.color);
  } else {
    m.turned([0,0,0],[[0,0],[.144,0],[.153,.016],[.147,.035],[.092,.045],[.022,.057],[0,.057]],'brass',brass);
  }
  const base=table?.23:.05, shadeBase=table?.267:1.28, top=table?.50:1.60;
  m.rail([0,base,0],[0,top-.025,0],table?.013:.010,.010,'brass',table?brass:m.color);
  const radius=table?.15:.175;
  m.turned([0,0,0],[[radius-.004,shadeBase],[radius,shadeBase],[radius*.72,top],[radius*.72-.004,top]],'paper','#f9e4bb');
  for(const [y,r] of [[shadeBase,radius],[top,radius*.72]]) {
    const hem=m.part(new T.TorusGeometry(r,.0027,6,48),'cloth','#d9c397',[0,y,0]);
    hem.rotation.x=Math.PI/2;
  }
  for(let i=0;i<3;i++) m.rail([0,top-.04,0],[radius*.70*Math.cos(i*tau/3),top-.006,radius*.70*Math.sin(i*tau/3)],.002,.002,'brass',brass);
}

function fig(m: Workshop, split: boolean) {
  const pot = '#b47e60', bark = '#84644a';
  m.turned([0,0,0],[[0,0],[.112,0],[.125,.018],[.17,.29],[.18,.30],[.18,.323],[.16,.323],[.156,.285],[0,.285]],'ceramic',pot);
  m.turned([0,0,0],[[0,.296],[.16,.296],[.16,.301],[0,.301]],'wood','#49382b');
  const count=split ? 11 : 21;
  const height=split ? 1.05 : 1.75;
  m.curve([[0,.3,0],[.022,height*.53,-.018],[-.025,height*.80,.014],[0,height,0]],.012,'wood',bark);
  for (let i=0;i<count;i++) {
    const t=i/(count-1), angle=i*2.39996, base=.38+t*(height-.43);
    const outward=.10+.045*Math.sin(i*4.12), length=.23-.085*t;
    const startY=split ? .34+(.22*t) : base;
    const leafY=split ? .57+.47*t : base+.046;
    const dx=Math.cos(angle), dz=Math.sin(angle);
    m.curve([[0,startY,0],[dx*outward*.5,(startY+leafY)/2+.02,dz*outward*.5],[dx*outward,leafY,dz*outward]],.005,'wood',split?'#72804a':bark);
    const rows=24, cols=8, geometry=new T.PlaneGeometry(1,1,cols,rows);
    const vertices=geometry.attributes.position;
    function blade(u:number,v:number):Point {
      const mid=outward+length*u;
      const notch=split ? 1-.66*Math.pow(Math.max(0,Math.sin(u*34+(v>0?.5:0))),5)*Math.min(u*5,1) : .86+.14*Math.cos(u*9);
      const halfWidth=.095*Math.pow(Math.sin(Math.PI*u),.69)*notch;
      const across=v*halfWidth, ridge=.026*Math.sin(u*Math.PI);
      return [dx*mid-dz*across,leafY+.082*Math.sin(u*Math.PI)-.065*u+ridge*(1-Math.abs(v))+.014*v*Math.sin(i),dz*mid+dx*across];
    }
    for(let row=0;row<=rows;row++) for(let col=0;col<=cols;col++) vertices.setXYZ(row*(cols+1)+col,...blade(row/rows,2*col/cols-1));
    geometry.computeVertexNormals();
    const leafTint=new T.Color(m.color).lerp(new T.Color(['#254331','#476d40','#849654'][i%3]),.63);
    m.part(geometry,'leaf','#'+leafTint.getHexString(),[0,0,0]);
    m.curve([0,.22,.5,.76,.98].map(u=>blade(u,0)),.0018,'leaf','#99a26e');
  }
}

function cabinet(model: Workshop, doors: number, tall: boolean) {
  const { panel, rail, color } = model;
  const width = doors * .57;
  const height = tall ? 2.1 : .8;
  const base = tall ? .085 : .18;
  const brass = '#c29a62';
  const recess = '#493729';
  const inset = '#' + new T.Color(color).multiplyScalar(.76).getHexString();
  if (tall) {
    panel([0,base/2,0],[width-.07,base,.48],.006,'wood',inset);
  } else {
    for (const side of [-1,1]) for (const end of [-1,1]) {
      rail([side*(width/2-.08),0,end*.22],[side*(width/2-.13),base,end*.19],.018,.033,'wood',inset);
    }
  }
  panel([0,(height+base)/2,-.025],[width,height-base,.52],.009,'wood',color);
  panel([0,height-.015,0],[width+.016,.03,.58],.006,'wood',color);
  panel([0,(height+base)/2,.234],[width-.025,height-base-.05,.012],.002,'wood',recess);
  const doorHeight=height-base-.065, center=base+.027+doorHeight/2;
  for (let index=0;index<doors;index++) {
    const middle=(index-(doors-1)/2)*.57;
    panel([middle,center,.248],[.557,doorHeight,.023],.004,'wood',inset);
    for (const side of [-1,1]) {
      panel([middle+.254*side,center,.269],[.049,doorHeight,.026],.004,'wood',color);
      panel([middle,center+side*(doorHeight/2-.026),.269],[.46,.052,.026],.004,'wood',color);
    }
    if (!tall || index === doors-1) {
      for (let flute=-9;flute<=9;flute++) {
        const across=middle+flute*.023;
        rail([across,center-doorHeight/2+.055,.26],[across,center+doorHeight/2-.055,.26],.009,.009,'wood',color);
      }
    } else {
      panel([middle,center,.259],[.421,doorHeight-.145,.014],.006,'wood',color);
      panel([middle,base+.48,.27],[.463,.048,.024],.003,'wood',color);
    }
    const handle=middle+(index%2===0?.253:-.253), reach=tall?.16:.061;
    for (const side of [-1,1]) {
      rail([handle,center+side*reach,.28],[handle,center+side*reach,.316],.012,.009,'brass',brass);
    }
    rail([handle,center-reach-.017,.316],[handle,center+reach+.017,.316],.011,.011,'brass',brass);
  }
}

function drawers(model: Workshop, mirror: boolean) {
  const { panel, rail, color } = model;
  const width=mirror?1.12:.55, height=mirror?.81:.6, rows=mirror?3:2;
  const dark='#'+new T.Color(color).multiplyScalar(.43).getHexString();
  for(const side of [-1,1]) for (const end of [-1,1]) {
    rail([side*(width/2-.043),0,end*.19],[side*(width/2-.065),.155,end*.16],.017,.029,'wood',dark);
  }
  panel([0,(height+.12)/2,-.016],[width,height-.12,.41],.014,'wood',color);
  panel([0,height-.016,0],[width+.02,.032,.46],.009,'wood',color);
  panel([0,(height+.11)/2,.19],[width-.036,height-.18,.013],.003,'wood',dark);
  const spacing=(height-.18)/rows;
  for (let row=0;row<rows;row++) {
    const level=.145+spacing*(row+.5);
    panel([0,level,.203],[width-.046,spacing-.009,.026],.006,'wood',color);
    for (const across of mirror ? [-.26,.26] : [0]) {
      for (const side of [-1,1]) rail([across+side*.058,level,.21],[across+side*.058,level,.241],.007,.007,'brass','#b58e59');
      rail([across-.08,level,.241],[across+.08,level,.241],.008,.008,'brass','#b58e59');
    }
  }
  if (mirror) {
    const frame=model.part(new T.TorusGeometry(.295,.016,10,64),'brass','#b58e59',[0,1.10,-.177]);
    const glass=model.part(new T.CircleGeometry(.292,64),'ceramic','#c0ced0',[0,1.10,-.176]);
    glass.material.side=T.DoubleSide;
    glass.material.roughness=.09;
    frame.scale.x=glass.scale.x=1.16;
  }
}

function bentwoodChair(model: Workshop) {
  const { rail, curve, color, panel }=model;
  panel([0,.409,0],[.465,.05,.446],.023,'wood',color);
  panel([0,.449,.012],[.45,.068,.413],.033,'cloth','#ded3bc');
  for(const side of [-1,1]) {
    rail([side*.212,0,.205],[side*.18,.406,.155],.014,.024,'wood',color);
    curve([[side*.22,0,-.225],[side*.19,.39,-.153],[side*.214,.665,-.194],[side*.23,.78,-.175]],.021,'wood',color);
    rail([side*.19,.28,-.16],[side*.19,.28,.169],.011,.011,'wood',color);
    curve([[0,.428,-.182],[0,.582,-.22],[side*.052,.711,-.236],[side*.172,.8,-.207]],.016,'wood',color);
  }
  curve([[-.235,.78,-.156],[-.15,.82,-.215],[0,.835,-.234],[.15,.82,-.215],[.235,.78,-.156]],.026,'wood',color);
}

function trestleTable(model: Workshop, width: number) {
  const { panel, rail, color }=model;
  panel([0,.735,0],[width,.05,1],.019,'wood',color);
  panel([0,.694,0],[width-.125,.04,.88],.013,'wood',color);
  for(const side of [-1,1]) {
    const across=side*(width/2-.25);
    for(const end of [-1,1]) rail([across+side*.09,0,end*.411],[across,.70,end*.226],.034,.056,'wood',color);
    panel([across,.33,0],[.066,.081,.642],.012,'wood',color);
  }
  panel([0,.33,0],[width-.42,.069,.054],.011,'wood',color);
}

function bench(model: Workshop) {
  const { panel, rail, color }=model;
  panel([0,.295,0],[1.27,.068,.408],.016,'wood','#8c6649');
  for (const side of [-1,1]) for(const end of [-1,1]) {
    rail([side*.62,0,end*.196],[side*.56,.29,end*.155],.018,.034,'wood','#815a40');
  }
  for (let index=-5;index<=5;index++) {
    panel([index*.121,.38,0],[.12,.145,.45],.055,'cloth',color);
  }
}

const walnut = '#765039', linen = '#eee4cf', gold = '#b69461';
const sides = [-1, 1];

function legs(m: Workshop, x: number, z: number, h: number, tint = walnut) {
  for (const i of sides) for (const j of sides)
    m.rail([i*x,0,j*z],[i*x*.92,h,j*z*.92],.021,.036,'wood',tint);
}

function settee(m: Workshop, style: 'love'|'channel'|'day'|'modular') {
  const { panel, rail, color } = m;
  const w = style === 'love' ? 1.55 : 2.15;
  legs(m,w/2-.1,.34,.19);
  panel([0,.19,0],[w,.105,.85],.042,'wood',walnut);
  const n = style === 'modular' ? 3 : style === 'day' ? 1 : 2;
  for(let i=0;i<n;i++)
    panel([(i-(n-1)/2)*w/n,.35,0],[w/n-.006,.235,.89],.09,'cloth',color);
  if(style !== 'day') {
    const count = style === 'channel' ? 14 : n;
    for(let i=0;i<count;i++)
      panel([(i-(count-1)/2)*w/count,.63,-.345],[w/count,.52,.21],.09,'cloth',color).rotation.x=-.12;
  }
  for(const s of sides) {
    const x = s*(w/2-.105);
    if(style === 'day') {
      rail([x,.55,-.4],[x,.55,.4],.11,.11,'cloth',linen);
      rail([x,.55,.4],[x,.55,.413],.086,.085,'cloth',color);
    } else if(style !== 'modular') {
      panel([x,.485,0],[.21,.38,.88],.1,'cloth',color);
      panel([x-s*.19,.61,-.11],[.17,.37,.37],.08,'cloth',s<0?linen:'#ceae83').rotation.z=-s*.31;
    }
  }
}

function sleep(m: Workshop, style: 'canopy'|'platform'|'bunk'|'fluted') {
  const { panel, rail, color } = m;
  const bunk = style === 'bunk', w = bunk ? 1 : 1.76;
  for(const y of bunk ? [.24,1.28] : [style === 'platform' ? .16 : .3]) {
    panel([0,y,0],[w,.13,2.12],.025,'wood',color);
    panel([0,y+.16,0],[w-.12,.22,2],.067,'cloth',linen);
    panel([0,y+.205,.31],[w-.085,.19,1.36],.065,'cloth',bunk?'#8296a5':'#d4c2a7');
    panel([0,y+.304,-.255],[w-.08,.053,.24],.026,'cloth',linen);
    panel([0,y+.31,.68],[w-.07,.04,.38],.019,'cloth',bunk?'#43586a':'#898c70');
    for(const s of bunk ? [0] : sides)
      panel([s*.39,y+.34,-.708],[.74,.16,.439],.078,'cloth',linen).rotation.x=.14;
  }
  if(bunk || style === 'canopy') {
    const h = bunk ? 1.78 : 2.12;
    for(const s of sides) {
      for(const j of sides) panel([s*w/2,h/2,j],[.061,h,.062],.009,'wood',color);
      panel([0,h,s],[w,.062,.061],.009,'wood',color);
      panel([s*w/2,h,0],[.058,.06,2],.009,'wood',color);
    }
    if(bunk) {
      for(const z of [.35,.85]) rail([.61,0,z],[.52,h,z],.024,.024,'wood',color);
      for(let i=1;i<=5;i++) panel([.61-i*.015,i*.27,.6],[.06,.04,.51],.009,'wood',color);
    }
  } else panel([0,.12,0],[w-.27,.24,1.83],.03,'wood',walnut);
  if(!bunk) {
    const fluted = style === 'fluted', count = fluted ? 10 : 1;
    for(let i=0;i<count;i++) panel([(i-(count-1)/2)*w/count,.59,-1.04],[w/count,fluted?1.12:.59,.11],.05,fluted?'cloth':'wood',color);
  }
}

function roundTop(m: Workshop, x: number, z: number, h: number, r: number, tint: string) {
  m.turned([x,h,z],[[0,-.05],[r-.01,-.05],[r,-.038],[r,-.01],[r-.01,0],[0,0]],'wood',tint);
  m.turned([x,0,z],[[0,0],[r*.68,0],[r*.68,.026],[r*.34,.05],[.046,.1],[.046,h-.09],[r*.45,h-.045],[0,h-.045]],'brass','#53463b');
}

function shelves(m: Workshop, w: number, h: number, rows: number, cols: number, style = '') {
  const { panel, color } = m;
  for(let i=0;i<=rows;i++) panel([0,.05+i*h/rows,0],[w,.04,.38],.008,'wood',color);
  for(let i=0;i<=cols;i++) {
    const x = (i/cols-.5)*(w-.039);
    if(style === 'open') {
      for(const s of sides) panel([x,h/2,s*.16],[.035,h+.1,.035],.008,'brass','#49433d');
    } else panel([x,h/2,0],[.039,h+.1,.38],.008,'wood',color);
  }
  if(style === 'wine') {
    for(let i=0;i<rows*cols;i++) {
      if(i%4===2) continue;
      m.turned([((i%cols+.5)/cols-.5)*(w-.039),.12+Math.floor(i/cols)*h/rows,0],
        [[0,-.16],[.05,-.16],[.05,.054],[.02,.09],[.02,.17],[0,.17]],'ceramic',i%2?'#414938':'#573738').rotation.x=Math.PI/2;
    }
  }
  if(style === 'books') {
    for(let i=0;i<cols;i++) for(let j=0;j<5;j++)
      panel([-.5*w+.075+i*(w-.04)/cols+j*.046,.07+h*(i%rows)/rows+.137,0],
        [.042,.274,.27],.005,'cloth',['#48575d','#bd9368',linen,'#7d4938','#858565'][j]);
  }
}

function slatted(m: Workshop, divider: boolean) {
  const {panel,color} = m;
  if(divider) {
    for(const s of sides) panel([s*.56,.023,0],[.09,.046,.36],.01,'wood',walnut);
    for(const y of [.07,1.78]) panel([0,y,0],[1.5,.07,.09],.012,'wood',color);
    for(let i=-10;i<=10;i++) panel([i*.07,.92,0],[.039,1.7,.07],.008,'wood',color).rotation.y=.36;
  } else {
    legs(m,.28,.14,.42,color);
    for(let i=-3;i<=3;i++) panel([0,.43,i*.051],[.66,.053,.044],.01,'wood',color);
    for(const s of sides) panel([s*.23,.39,0],[.062,.045,.35],.006,'wood',walnut);
  }
}

function light(m: Workshop, kind: 'cap'|'globe'|'stone') {
  const {turned,color} = m;
  if(kind === 'cap') {
    turned([0,0,0],[[0,0],[.113,0],[.11,.03],[.05,.22],[.05,.27],[0,.27]],'ceramic',color);
    turned([0,.24,0],[[0,0],[.196,0],[.196,.03],[.18,.09],[.14,.14],[.08,.17],[0,.18]],'ceramic',color);
  } else if(kind === 'globe') {
    turned([0,0,0],[[0,0],[.19,0],[.18,.04],[.021,.055],[.021,1.2],[.082,1.23],[0,1.23]],'brass',color);
    m.part(new T.SphereGeometry(.17,32,20),'paper','#fff2ce',[0,1.38,0]);
  } else {
    for(let i=0;i<3;i++) m.part(new T.SphereGeometry(.14-.021*i,24,16),'ceramic',i===1?linen:color,[0,.062+i*.12,0]).scale.y=.48+i*.11;
    m.rail([0,.34,0],[0,.58,0],.015,.015,'brass',gold);
    turned([0,.4,0],[[.21,0],[.157,.24],[.15,.24],[.204,0]],'paper','#ffeaca');
  }
}

type Builder = (m: Workshop) => void;
const builders: Record<string, Builder> = {
  'sofa-loveseat': m => settee(m,'love'),
  'sofa-channel': m => settee(m,'channel'),
  'sofa-daybed': m => settee(m,'day'),
  'sofa-armless': m => settee(m,'modular'),
  'bed-bunk': m => sleep(m,'bunk'),
  'bed-canopy': m => sleep(m,'canopy'),
  'bed-platform': m => sleep(m,'platform'),
  'bed-fluted': m => sleep(m,'fluted'),
  'round-pouf': m => {
    m.turned([0,0,0],[[0,0],[.25,0],[.3,.04],[.315,.1],[.315,.31],[.3,.37],[.26,.405],[0,.42]],'cloth',m.color);
    for(const y of [.08,.34]) m.part(new T.TorusGeometry(.312,.005,6,48),'cloth',linen,[0,y,0]).rotation.x=Math.PI/2;
  },
  'piano-bench': m => {
    legs(m,.43,.15,.39);
    m.panel([0,.37,0],[.96,.09,.39],.014,'wood',walnut);
    for(let i=-3;i<=3;i++) m.panel([i*.135,.456,0],[.135,.115,.39],.047,'cloth',m.color);
  },
  'cafe-stool': m => {
    legs(m,.15,.15,.44,m.color);
    m.rail([0,.42,0],[0,.48,0],.185,.2,'wood',m.color);
    for(const s of sides) m.rail([-.15,.18,s*.145],[.15,.18,s*.145],.015,.015,'wood',m.color);
  },
  'bistro-table': m => roundTop(m,0,0,.75,.43,m.color),
  'nesting-tables': m => { roundTop(m,-.24,-.08,.44,.36,m.color); roundTop(m,.23,.09,.31,.28,walnut); },
  'waterfall-desk': m => {
    m.panel([0,.735,0],[1.35,.061,.66],.024,'wood',m.color);
    for(const s of sides) m.panel([s*.645,.36,0],[.061,.72,.66],.019,'wood',m.color);
    m.panel([-.31,.645,0],[.59,.12,.62],.016,'wood',walnut);
    m.panel([-.31,.645,.325],[.17,.016,.035],.006,'brass',gold);
  },
  'drum-table': m => {
    m.turned([0,0,0],[[0,0],[.18,0],[.18,.48],[.23,.48],[.23,.52],[0,.52]],'wood',m.color);
    for(let i=0;i<32;i++) {
      const x=.179*Math.cos(i*tau/32), z=.179*Math.sin(i*tau/32);
      m.rail([x,.03,z],[x,.48,z],.017,.017,'wood',m.color);
    }
  },
  'cube-shelf': m => shelves(m,1.25,1.2,3,3,'books'),
  'shoe-rack': m => shelves(m,.9,.5,3,1),
  'record-console': m => shelves(m,1.5,.45,1,4,'books'),
  'linen-chest': m => {
    m.panel([0,.22,0],[1.08,.42,.49],.025,'wood',m.color);
    m.panel([0,.47,0],[1.1,.067,.5],.018,'wood',m.color);
    for(const s of sides) m.panel([s*.35,.4,.25],[.05,.115,.015],.006,'brass',gold);
  },
  'coat-tree': m => {
    m.rail([0,0,0],[0,1.76,0],.04,.026,'wood',m.color);
    for(let i=0;i<6;i++) {
      const x=.25*Math.cos(i*tau/6), z=.25*Math.sin(i*tau/6);
      m.rail([0,1+i*.1,0],[x,1.24+i*.1,z],.019,.016,'wood',m.color);
      if(i%2===0) m.rail([x,0,z],[0,.25,0],.03,.024,'wood',m.color);
    }
  },
  'kitchen-rack': m => shelves(m,.95,1.63,4,1,'open'),
  'kitchen-wine': m => shelves(m,.74,.8,5,4,'wine'),
  'kitchen-block': m => {
    legs(m,.54,.295,.86,walnut);
    m.panel([0,.16,0],[1.1,.05,.6],.012,'wood',walnut);
    m.panel([0,.78,0],[1.06,.15,.55],.015,'wood',walnut);
    for(let i=-4;i<=4;i++) m.panel([i*.137,.89,0],[.137,.096,.72],.006,'wood',i%2?m.color:'#c69d72');
  },
  'bath-shelf': m => shelves(m,.5,1.03,3,1,'open'),
  'bath-stool': m => slatted(m,false),
  'bath-ladder': m => {
    for(const s of sides) m.rail([s*.25,0,.19],[s*.25,1.65,-.19],.023,.023,'wood',m.color);
    for(let i=1;i<=5;i++) {
      const z=.19-i*.065;
      m.rail([-.25,i*.28,z],[.25,i*.28,z],.016,.016,'wood',m.color);
      if(i%2) m.panel([0,i*.28-.105,z+.037],[.34,.255,.055],.019,'cloth',i===3?'#889787':linen).rotation.x=-.22;
    }
  },
  'lamp-mushroom': m => light(m,'cap'),
  'lamp-globe': m => light(m,'globe'),
  'lamp-stack': m => light(m,'stone'),
  'slat-divider': m => slatted(m,true),
  'plant-stand': m => {
    legs(m,.11,.11,.44);
    m.turned([0,.4,0],[[0,0],[.134,0],[.175,.24],[.16,.24],[.15,.2],[0,.2]],'ceramic',m.color);
    for(let i=0;i<16;i++) {
      const leaf=m.part(new T.SphereGeometry(1,12,10),'leaf',i%2?'#54745b':'#769774',[0,.61,0]);
      leaf.scale.set(.047,.135,.025);
      leaf.rotation.order='YXZ';
      leaf.rotation.y=i*2.4;
      leaf.rotation.x=.1+i*.08;
      leaf.translateY(.108);
    }
  },
  'ring-sculpture': m => {
    m.panel([0,.055,0],[.34,.11,.22],.012,'wood',walnut);
    m.part(new T.TorusGeometry(.18,.067,16,48),'ceramic',m.color,[0,.34,0]);
  },
  'wardrobe-3door-01': model => cabinet(model,3,true),
  'kitchen-pantry-01': model => cabinet(model,2,true),
  'credenza-mcm-01': model => cabinet(model,4,false),
  'sideboard-01': model => cabinet(model,3,false),
  'dresser-01': model => drawers(model,true),
  'nightstand-01': model => drawers(model,false),
  'bench-end-01': bench,
  'dining-chair-01': bentwoodChair,
  'dining-table-01': model => trestleTable(model,2.2),
  'dining-table-small-01': model => trestleTable(model,1.5),
  'sofa-3seat-01': m => sofa(m,false), 'sofa-lshape-01': m => sofa(m,true),
  'armchair-01': m => loungeChair(m,false), 'spindle-lounge-chair': m => loungeChair(m,true),
  'paper-lantern-floor-lamp': lantern, 'round-coffee-table-01': pedestalTable,
  'magnolia-floor-vase': blossomVase, 'table-lamp-01': m => shadedLamp(m,true),
  'floor-lamp-01': m => shadedLamp(m,false),
  'plant-fiddle-01': m => fig(m,false), 'plant-monstera-01': m => fig(m,true),
};

export function detailedFurniture(template: CatalogItem, color: string, wood: T.Texture, cloth: T.Texture) {
  const build = builders[template.id];
  if (!build) return;
  const model = workshop(color,wood,cloth);
  build(model);
  return model.finishModel(template.dimensions);
}
