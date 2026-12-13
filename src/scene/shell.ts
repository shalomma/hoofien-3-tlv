import * as T from 'three'
import { CEILING, FLOOR_END, PLAN_LEFT, PLAN_WIDTH, PLAN_TOP, UPPER_OFFSET, slabs, rotationY } from '../model/plan'
import { ORIGINAL } from '../model/original'
import { measuredPieces, type CatalogId } from '../model/catalog'
import { pieceTemplate, type PieceId } from './pieces'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Reflector } from 'three/addons/objects/Reflector.js'

export function createShell(canvas: HTMLCanvasElement) {
// Plan coordinates in apt.jpeg. Translate the upper floor 511 px left to align stairs.
const scene=new T.Scene()
const renderer=new T.WebGLRenderer({canvas,alpha:true})
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
// Screen-space contact shading. Opposite depth slopes cancel on a flat
// surface and add at an inside corner, even when both walls face away from the sun.
const depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
const modelTarget=new T.WebGLRenderTarget(1,1,{
 samples:4,colorSpace:T.SRGBColorSpace,
 depthTexture
})
depthTexture.minFilter=depthTexture.magFilter=T.NearestFilter
const contactScene=new T.Scene(),contactCamera=new T.OrthographicCamera(-1,1,1,-1,0,1)
const contact=new T.ShaderMaterial({
 uniforms:{
  image:{value:modelTarget.texture},depthMap:{value:depthTexture},
  projection:{value:new T.Matrix4()},perspective:{value:false}
 },
 depthTest:false,depthWrite:false,
 vertexShader:`
  varying vec2 coord;
  void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
 `,
 fragmentShader:`
  varying vec2 coord;
  uniform sampler2D image;
  uniform highp sampler2D depthMap;
  uniform mat4 projection;
  uniform bool perspective;
  float distanceAt(vec2 p){
   float z=texture2D(depthMap,p).r*2.-1.;
   return (projection[3][2]-z*projection[3][3])/(projection[2][2]-z*projection[2][3]);
  }
  void main(){
   vec4 color=texture2D(image,coord);
   float depth=distanceAt(coord);
   vec2 scale=vec2(projection[0][0],projection[1][1])*.5/(perspective?depth:1.);
   // Rotate the sampling pattern per pixel to avoid bands around silhouettes.
   float rotation=3.14159*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
   float shade=0.;
   for(int i=0;i<12;i++){
    float angle=rotation+float(i)*2.4;
    float radius=1.5+(perspective?15.:21.)*pow((float(i)+1.)/12.,2.);
    vec2 stepUV=vec2(cos(angle),sin(angle))*scale*radius;
    vec2 delta=depth-vec2(distanceAt(coord+stepUV),distanceAt(coord-stepUV));
    vec2 slope=delta/sqrt(delta*delta+radius*radius);
    float fade=1.-smoothstep(12.,36.,max(abs(delta.x),abs(delta.y)));
    shade+=max(0.,slope.x+slope.y-.025)*fade;
   }
   // Resolve antialiased silhouettes in the canvas's premultiplied color space.
   gl_FragColor=vec4(color.rgb/max(color.a,.001)*exp(-shade*.088),color.a);
   #include <colorspace_fragment>
   gl_FragColor.rgb*=color.a;
  }
 `
})
contactScene.add(new T.Mesh(new T.PlaneGeometry(2,2),contact))
function renderModel(camera: T.PerspectiveCamera | T.OrthographicCamera){
 modelTarget.setSize(canvas.width,canvas.height)
 renderer.setRenderTarget(modelTarget)
 renderer.render(scene,camera)
 renderer.setRenderTarget(null)
 contact.uniforms.projection.value.copy(camera.projectionMatrix)
 contact.uniforms.perspective.value=camera instanceof T.PerspectiveCamera
 renderer.render(contactScene,contactCamera)
}
const skyLight=new T.HemisphereLight(0xf5f8ff,0xf1eae4,1.76)
scene.add(skyLight)
const daylight=new T.PointLight(0xf6faff,29000,750)
scene.add(daylight)
const sun=new T.DirectionalLight(0xfff5e2,1.84)
sun.position.set(760,1200,250); sun.target.position.set(280,0,730)
Object.assign(sun.shadow.camera,{left:-850,right:850,top:850,bottom:-850,near:10,far:3000})
sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.35;sun.shadow.bias=-.00012
sun.shadow.radius=3;sun.castShadow=true;scene.add(sun,sun.target)
const white=0xfaf7ef, stone=0xbdb8b1, ink=0x303337, oak=0xd8b78e, metal=0xb7bdbe, linen=0xe7e1d6
const cube=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(1,1,1,40),materials=new Map<number,T.MeshStandardMaterial>()
let parent = new T.Group(), offset = 0, ceil = CEILING.lower
function group(p: T.Object3D=parent){const g=new T.Group();p.add(g);return g}
function mesh(geo: T.BufferGeometry,c: number,x: number,y: number,z: number,w: number,h: number,d: number): T.Mesh<T.BufferGeometry,T.Material>{
  if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.83}))
  const m=new T.Mesh(geo,materials.get(c)!);m.position.set(x-offset,y,z);m.scale.set(w,h,d)
  m.castShadow=m.receiveShadow=true;parent.add(m);return m
}
function box(x: number,z: number,w: number,d: number,y: number,h: number,c: number,r=0){
  if(r)return mesh(new RoundedBoxGeometry(w,h,d,2,r),c,x+w/2,y+h/2,z+d/2,1,1,1)
  return mesh(cube,c,x+w/2,y+h/2,z+d/2,w,h,d)
}
function disk(x: number,z: number,r: number,y: number,h: number,c: number){return mesh(cylinder,c,x,y+h/2,z,r,h,r)}
// Keep the cut edge legible against the page and vary perpendicular faces
// slightly so corners still read in the shade. Share one box across both floors.
const wallGeometry=cube.clone(),wallColors=[]
const wallMaterial=new T.MeshStandardMaterial({color:white,roughness:.83,vertexColors:true})
const normals=wallGeometry.attributes.normal
for(let i=0;i<normals.count;i++){
  const tone=normals.getY(i)>0 ? .38 : normals.getX(i) ? 1 : .79
  wallColors.push(tone,tone,tone)
}
wallGeometry.setAttribute('color',new T.Float32BufferAttribute(wallColors,3))
type FloorPlate = T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
const levels: T.Group[] = [], walls: {m:T.Object3D;side:string;h:number}[] = []
const floors: FloorPlate[] = [], ceilings: T.Object3D[] = []
function start(i: number,end: number){
  const floor=i ? 'upper' : 'lower'
  parent=group(scene);levels.push(parent);offset=i*UPPER_OFFSET;ceil=CEILING[floor]
  const x=offset+PLAN_LEFT
  if(!i){
    ceilings.push(box(x,128,396,668,ceil,3,white),box(x+78,796,318,262,ceil,3,white),box(x,1058,396,180,ceil,3,white))
    // The stair opening continues up to the landing.
    ceilings.push(box(x,1058,78,4,ceil,150,white),box(x,792,78,4,ceil,150,white),box(x+78,796,4,262,ceil,150,white),box(x-5,796,5,262,ceil,150,white),box(x,796,78,262,ceil+150,4,white))
  }
  function slab(a: number,b: number,w: number,d: number){
    box(a,b,w,d,-14,13,0xc4bfb6)
    const plate=box(a,b,w,d,-1,1,stone)
    plate.material=new T.MeshStandardMaterial({roughness:.86})
    const uv=plate.geometry.clone();plate.geometry=uv
    const attr=uv.attributes.uv,pos=uv.attributes.position
    for(let n=0;n<attr.count;n++)attr.setXY(n,(a-x+w*(.5+pos.getX(n)))/PLAN_WIDTH,(b-PLAN_TOP+d*(.5+pos.getZ(n)))/PLAN_WIDTH)
    floors.push(plate as FloorPlate)
  }
  for (const rect of slabs(floor)) slab(rect.x+offset,rect.z,rect.width,rect.depth)
  wall(x-20,109,20,end-89,'left');wall(x+396,109,20,end-89,'right')
}
function wall(x: number,z: number,w: number,d: number,side='inside',c=white){
  const m=box(x,z,w,d,0,ceil,c)
  if(c===white){m.geometry=wallGeometry;m.material=wallMaterial}
  walls.push({m,side,h:ceil})
}
function windowFrame(x: number,z: number,w: number,n: number,sill: number,top: number,side: string){
  const g=group(),prev=parent;parent=g
  if(sill)box(x,z,w,13,0,sill,white)
  for(let j=0;j<=n;j++)box(x+(w-5)*j/n,z,5,9,sill,top-sill,ink)
  for(const h of [sill,top-4])box(x,z,w,9,h,4,ink)
  if(top<ceil)box(x,z,w,13,top,ceil-top,white)
  walls.push({m:g,side,h:0});parent=prev
}
function toilet(x: number,z: number,angle=0){
  const last=parent;parent=group();parent.position.set(x-offset,0,z);parent.rotation.y=angle
  box(offset-17,-27,34,16,0,70,white,3)
  disk(offset,0,18,0,40,white).scale.z=24
  disk(offset,2,13,40,1,stone).scale.z=17
  parent=last
}
function staircase(upper: boolean){
  for(let j=upper?2:0;j<13;j++)box(83+offset,735+j*24.8,74,24.6,(j+1)*(270*396/420/14)-8-(upper?270*396/420:0),8,stone,1)
  if(upper){
    for(let z=796;z<1060;z+=5)box(669,z,1,1,0,90,white)
    for(let y=0;y<90;y+=5)box(669,796,1,264,y,1,white)
    box(668,796,4,264,90,4,white);box(594,796,75,4,0,90,white)
  }else{
    const angle=Math.atan(270*396/420/14/24.8)
    const rail=group(),prev=parent;parent=rail;rail.position.set(157,54,796);rail.rotation.x=-angle
    for(const y of [-3,75])box(-2,0,4,275,y,4,white)
    for(let j=0;j<=274;j+=4)box(-.6,j,1.2,1,0,76,white)
    for(let j=0;j<75;j+=5)box(-.6,0,1.2,274,j,1,white)
    parent=prev
    for(const z of [796,922])box(155,z,4,4,46+(z-796)*.73,104,white)
  }
}
// Helpers for furnishings. Local +Z points towards a chair's back.
const chalk=0xf6f5f1, plaster=0xe4e3df, trim=0xcccac6, chrome=0x989ca0, birch=0xe2c4a0, dark=0x28282a
const sphere=new T.SphereGeometry(1,32,24),leafShape=new T.SphereGeometry(1,10,8)
const glow=new T.MeshBasicMaterial({color:0xfff4d7})
function placed(x: number,z: number,angle: number,build: () => void){
 const prev=parent
 parent=group();parent.position.set(x-offset,0,z);parent.rotation.y=angle
 build()
 parent=prev
}
function plant(x: number,z: number,y: number,r: number,pot=linen){
 disk(x,z,r,y,r*1.45,pot)
 disk(x,z,r*.87,y+r*1.45,.5,0x524934)
 for(let j=0;j<13;j++){
  const a=j*2.4,t=.25+j*.075
  const leaf=mesh(leafShape,[0x4e7443,0x7c994a,0x355b46][j%3],
    x+Math.sin(a)*r*t,y+r*(3.5-t),z+Math.cos(a)*r*t,r*.37,r*1.9,r*.14)
  leaf.rotation.set(t, a,0,'YXZ')
 }
}
// Displace the covers locally so the pinstripes follow the fabric.
function duvet(x: number,z: number,w: number,d: number,y: number,h: number,c: number,striped=false){
 const geo=new RoundedBoxGeometry(w,h,d,15,h*.42)
 const pos=geo.attributes.position,colors=[]
 for(let i=0;i<pos.count;i++){
  const u=pos.getX(i),v=pos.getZ(i),t=pos.getY(i)/h+.5
  const fold=Math.sin(u*.19+Math.sin(v*.06))*1.45+Math.sin(v*.25+u*.055)*.82+Math.cos(.48*u+.075*v)*.46
  const drape=Math.max(0,Math.abs(v)-d/2+11)
  pos.setY(i,pos.getY(i)+t*fold-drape*drape*.067)
  const tone=.97+.025*Math.sin(v*.27+u*.21)
  colors.push(tone,tone,tone)
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.computeVertexNormals()
 const m=mesh(geo,c,x+w/2,y+h/2,z+d/2,1,1,1)
 const material=(m.material as T.MeshStandardMaterial).clone()
 m.material=material
 material.vertexColors=true
 if(striped){
  const el=document.createElement('canvas');el.width=64;el.height=4
  const ctx=el.getContext('2d')!
  ctx.fillStyle='#fff';ctx.fillRect(0,0,64,4)
  ctx.fillStyle='#776860';ctx.fillRect(0,0,4,4)
  const map=new T.CanvasTexture(el)
  map.wrapS=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  for(let i=0;i<pos.count;i++)geo.attributes.uv.setXY(i,(pos.getX(i)+.58*Math.sin(pos.getZ(i)*.12))/5.8,.5)
  material.map=map
 }
}
function flowers(x: number,z: number,y: number,r: number,color: number){
 mesh(sphere,0x99af9f,x,y+r,z,r,r,r)
 disk(x,z,r*.53,y+r,r*1.55,0x99af9f)
 for(let j=0;j<11;j++){
  const a=2.4*j,h=r*(4.3+.75*Math.sin(j*5)),spread=r*(.5+j*.15)
  const dx=Math.cos(a)*spread,dz=Math.sin(a)*spread
  const stem=disk(x+dx*.5,z+dz*.5,r*.048,y,h,0x556a34)
  stem.rotation.set(Math.atan(dz/h),0,-Math.atan(dx/h))
  mesh(leafShape,j%4?color:linen,x+dx,y+h,z+dz,r*.39,r*.53,r*.38)
 }
}
function painting(x: number,z: number,y: number,w: number,h: number,angle: number){
 placed(x,z,angle,()=>{
  box(offset-w/2,-1,w,2,y,h,oak)
  box(offset-w/2+2,1,w-4,.5,y+2,h-4,0x218d94)
  const colors=[0xe39931,0x354f74,0xd4614b,0xf5d167,0x397463]
  for(let j=0;j<13;j++){
   const m=mesh(leafShape,colors[j%5],offset+w*.29*Math.sin(j*4),y+h*(.5+.27*Math.cos(j*7)),1.6+j*.08,w*.11,h*.18,.08)
   m.rotation.z=j*.83
  }
 })
}
// Three glass-fronted sections with recessed shelves and drawers.
function cabinet(x: number,z: number,w: number,h: number,angle: number,c: number,open=false){
 placed(x,z,angle,()=>{
  const a=offset-w/2
  box(a,-18,w,36,4,h-4,c,1)
  box(a-1,-19,w+2,40,h,3,c)
  box(a+3,18,w-6,1,h*.36,h*.59,open?0x766552:0x516165)
  for(let j=0;j<3;j++){
   const y=h*(.36+j*.19)
   box(a+3,19,w-6,2,y,1.5,oak)
   for(let k=0;k<6;k++){
    const u=a+6+k*(w-12)/6
    box(u,19,(w-12)/6-1,1.4,y+2,h*(.07+.023*((j+k)%5)),
     (open?[0xaa6756,linen,0x688290,oak]:[0x869190,0x657374,0xb0b2a7,0x434b50])[(j+k)%4])
   }
  }
  if(open)return
  for(const u of [a,a+w/2-2,a+w-4])box(u,18,4,4,h*.35,h*.61,c)
  box(a,19,w,3,h*.64,3,c)
  for(let j=0;j<3;j++){
   box(a+1,18,w-2,4,5+j*h*.11,h*.11-.7,c,.6)
   for(const s of [-1,1])mesh(leafShape,ink,offset+s*w*.22,5+h*(j+.5)*.11,23,1.3,1.3,1.3)
  }
 })
}
type Template = { origin: T.Group; cutawayHeight: number; shades: number[] }
const factories = new Map<CatalogId, () => Template>()
const templates = new Map<CatalogId, Template>()
for (const id of Object.keys(measuredPieces) as PieceId[]) factories.set(id, () => pieceTemplate(id))
const originals = new Map(ORIGINAL.items.map(item => [item.id, item]))
function furniture(id: string, build: () => void, shadows?: () => void, cutawayHeight = 1, shades: number[] = []) {
 const item = originals.get(id)
 if (!item) throw new Error('Unknown Original item ' + id)
 factories.set(item.catalogId, () => {
  const previous = parent, previousOffset = offset
  offset = item.floor === 'upper' ? UPPER_OFFSET : 0
  const origin = new T.Group()
  const local = (container: T.Group) => {
   const aligned = group(container)
   aligned.rotation.y = -rotationY(item.yawDeg)
   const authored = group(aligned)
   authored.position.set(-item.x, 0, -item.z)
   return authored
  }
  const visual = group(origin)
  const shade = group(origin)
  parent = local(visual)
  build()
  parent = local(shade)
  shadows?.()
  parent = previous
  offset = previousOffset
  return { origin, cutawayHeight, shades }
 })
}

function itemShadow(x: number,z: number,w: number,d: number,y?: number) {
 shadow(parent,x-offset,z,w,d,y)
}

function template(catalogId: CatalogId) {
 if (!templates.has(catalogId)) {
  const build = factories.get(catalogId)
  if (!build) throw new Error('Missing furniture factory for ' + catalogId)
  templates.set(catalogId, build())
 }
 return templates.get(catalogId)!
}

start(0,FLOOR_END.lower)
const lower=parent
// 00:40–00:54. A separately glazed office occupies the left balcony bay.
box(83,110,396,18,0,39,white)
for(let x=194;x<480;x+=10)box(x,118,1.2,2,39,63,ink)
box(191,117,288,4,101,3,ink)
windowFrame(83,113,109,1,39,ceil,'back')
windowFrame(83,266,109,1,0,ceil,'back')
windowFrame(192,266,287,4,0,ceil,'back')
const officeGlass=group()
parent=officeGlass
for(const z of [120,261])box(188,z,4,6,0,ceil,ink)
for(const y of [0,ceil-4])box(188,120,4,146,y,4,ink)
glass(189,123,1,142,ceil-2)
ceilings.push(box(87,122,100,6,ceil-19,16,linen))
parent=lower
staircase(false)
wall(83,1057,83,8,'inside',ink);wall(159,1065,7,30,'inside',ink);wall(159,1160,7,78,'inside',ink)
toilet(121,1198,Math.PI);box(87,1065,47,28,58,24,white,3);box(92,1068,37,21,82,1,metal)
windowFrame(83,1238,83,1,40,ceil,'front')
windowFrame(166,1238,95,1,0,ceil,'front')
windowFrame(261,1238,218,3,192,ceil,'front')
box(166,1238,95,7,191,5,ink)
// 00:00–00:07. Exterior access gallery beyond the entrance threshold.
// Its depth is approximate. Keep it outside the apartment cutaway.
const entry=group()
ceilings.push(entry)
parent=entry
box(83,1251,396,115,-8,8,0x9f9d98)
box(83,1251,396,115,ceil,5,chalk)
box(83,1251,83,4,0,191,chalk)
box(261,1251,218,4,0,191,chalk)
for(let x=86;x<479;x+=10)box(x,1362,1.4,2,0,100,ink)
for(const y of [12,96,101])box(83,1361,396,4,y,3,ink)
for(const x of [120,277,385])box(x,1337,73,22,1,19,0x836352)
const entryPlants=group(lower)
parent=entryPlants
for(const x of [134,171,292,322,400,440])plant(x,1348,12,9,0x836352)
parent=entry
// Dark louvered panel beside the WC.
for(let j=0;j<35;j++)box(166,1163,1.6,71,6+j*5.2,4.6,0x483330)
for(const z of [1162,1196,1230])box(167,z,2,4,0,190,0x362923)
for(const y of [0,93,185])box(166,1162,3,73,y,5,0x362923)
parent=lower
// Birch cabinets, refrigerator and peninsula
box(261,1173,62,65,0,184,chalk,2)
box(261,1172,62,1,117,1,ink);box(312,1172,4,1,148,21,ink)
box(324,1173,155,65,0,84,oak)
for(let j=1;j<4;j++)box(324+38.75*j,1196.6,.72,1,137,55,0x897663)
for(let j=1;j<5;j++)box(262+43*j,1006.6,.7,1,0,84,0x897663)
for(let j=0;j<4;j++)box(324+38.75*j,1197,38,41,137,55,oak,1)
box(324,1171,155,67,84,3,white)
// Estimated offsets from the side wall (396 plan units = 420 cm). Faucet relative to
// the four upper doors in the photo, sink rim at 00:15.5 and cooktop rim at 00:14.
const kitchenWall=479, sinkX=kitchenWall-84, cooktopX=kitchenWall-50
box(sinkX-27,1180,54,38,87,1,metal,2)
disk(sinkX,1221,1.5,87,27,metal);box(sinkX-1.5,1205,3,17,112,3,metal)
box(262,1007,217,58,0,84,oak)
box(261,982,218,85,84,3,white)
box(262,982,4,27,0,84,oak)
for(let i=0;i<4;i++)for(let j=0;j<3;j++){
 box(263+54*i,1065,53,1,1+j*28,27,oak)
 box(275+54*i,1066,29,2,25+j*28,1.3,white)
}
box(cooktopX-28.5,1009,57,57,87,2,ink)
for(const x of [cooktopX-14.5,cooktopX+14.5])for(const z of [1023,1052]){
 disk(x,z,8,89,1,metal);disk(x,z,6,90,1,ink)
 box(x-11,z-1,22,2,91,1.5,ink);box(x-1,z-11,2,22,91,1.5,ink)
}
const lights=group();ceilings.push(lights);parent=lights
box(162,944,317,44,206,24,white)
for(const x of [195,360])for(let i=0;i<4;i++)box(x,943,40,1,213+2*i,1,ink)
// Dining pendant, wall lights and open kitchen shelving.
disk(332,810,.66,159,ceil-159,ink)
const pendant=mesh(new T.SphereGeometry(1,38,21,0,Math.PI*2,.22,2.25),ink,332,159,810,25,22,25)
pendant.material=new T.MeshStandardMaterial({wireframe:true,color:ink})
mesh(sphere,white,332,157,810,6,7,6).material=glow
box(288,1021,147,5,157,5,white)
box(289,1022,145,3,156.8,.3,white).material=glow
for(const x of [302,416])disk(x,1023,.6,162,68,metal)
ac(469,504,-Math.PI/2)
box(83,325,12,20,162,4,white)
mesh(sphere,white,474,147,377,4,4,4)
for(const y of [126,159])box(457,1049,22,122,y,3,white)
parent=levels[offset ? 1 : 0]
for(let j=0;j<13;j++){
 const y=j<7?129:162,z=1060+j%7*16
 disk(466,z,5,y,12+j%3*3,[linen,0x738586,0xb5956b][j%3])
 disk(466,z,5.2,y+12+j%3*3,2,ink)
}
box(445,988,28,26,87,34,ink,3)
box(443,990,3,22,95,13,metal)
flowers(399,996,87,6,0xffb32f)
furniture('lower-kitchen-runner', () => {
box(328,1075,146,77,0,1,0xa5a6a3)
for(let i=0;i<7;i++)for(let j=0;j<3;j++)box(335+20*i,1084+23*j,12,12,1,.2,linen).rotation.y=.785
})
function chair(x: number,z: number,a: number,seat=43,c=ink){
 placed(x,z,a,()=>{
  for(const i of [-15,15])for(const j of [-15,15])disk(i,j,1.3,0,seat,ink)
  box(-20,-19,40,38,seat,4,c,2)
  box(-20,14,40,7,seat,seat>50?12:31,c,3).rotation.x=.13
 })
}
const honey=0xc18b54
furniture('lower-dining-table', () => {
disk(332,814,57,70,4,honey)
for(const x of [304,360])for(const z of [788,840])disk(x,z,3,0,70,honey)
flowers(332,814,74,7,0xe5ad68)
}, () => {
 itemShadow(332,814,242,224)
})
const chairX=332+66*Math.sin(.56),chairZ=814+66*Math.cos(.56)
furniture('lower-dining-chair-1', () => chair(chairX,chairZ,.56), () => itemShadow(chairX,chairZ,49,48,.25))
furniture('lower-counter-stool-1', () => chair(307,955,Math.PI,60,white))
furniture('lower-hutch', () => {
cabinet(458,838,98,180,-Math.PI/2,0x98b6ba)
plant(451,873,183,9,0x6e8371)
for(let j=0;j<24;j++)mesh(leafShape,j%2?0x496942:0x608153,444+Math.sin(j*2)*5,185-j*5,890,4,6,3).rotation.z=Math.cos(j*2)
}, undefined, .65)
painting(477,738,113,63,67,-Math.PI/2)
furniture('lower-bench', () => {
box(446,691,31,89,39,4,oak)
for(const z of [694,771])box(449,z,25,4,0,39,oak)
})
furniture('lower-lamp', () => {
disk(451,663,14,0,2,honey);disk(451,663,1,2,169,honey)
mesh(cylinder,honey,446,159,663,7,16,7).rotation.z=1.15
mesh(sphere,white,438,162,663,2,5,5).material=glow
})
// 00:32–00:44. Wall-mounted television, linen sofa and two rust chairs.
furniture('lower-media-console', () => {
box(85,401,36,198,7,37,white,2)
for(let j=0;j<4;j++){
 box(121,403+j*49,1,47,9,33,0xbcbab2)
 for(let i=0;i<10;i++)box(122,404+j*49,1,45,10+i*3.2,1.5,white)
}
for(const z of [405,590])for(const x of [89,115])disk(x,z,1.2,0,8,white)
}, () => {
 itemShadow(104,496,104,323)
})
box(84,428,5,144,61,83,ink,1)
box(89,430,1,140,63,79,0x182126)
furniture('lower-plant-1', () => plant(108,359,0,14))
furniture('lower-plant-2', () => plant(108,637,0,16,0xb8845e))
furniture('lower-plant-3', () => plant(440,319,0,19))
furniture('lower-rug', () => {
box(191,362,210,290,0,1.6,0xd5c9b5)
for(const [x,z,w,d,c] of [[191,362,99,137,0xe7dfd0],[290,362,111,137,0xb5aaa0],[290,499,111,153,0xdfd8cc]])
 box(x,z,w,d,1.6,.25,c)
}, undefined, 1, [0xe7dfd0,0xb5aaa0,0xdfd8cc])
const fabric=0xded2bf
furniture('lower-sofa', () => {
box(380,372,96,266,6,22,fabric,6)
for(const z of [387,505]){
 box(379,z,82,118,25,18,linen,8)
 box(448,z,28,118,26,55,fabric,11).rotation.z=-.13
 box(428,z+17,22,84,41,30,linen,10).rotation.z=-.27
}
for(const z of [372,623]){
 box(380,z,96,15,6,58,fabric,7)
 for(const x of [391,466])disk(x,z+7,2,0,7,ink)
}
}, () => {
 for(let z=430;z<630;z+=55)itemShadow(425,z,108,172,2.5)
}, 1, [linen])
const rust=0xb35439
furniture('lower-armchair-1', () => placed(309,335,2.88,()=>{
 for(const x of [-25,25])for(const b of [-21,21])disk(x,b,1.7,2,25,0x735240)
 box(-32,-32,64,62,25,13,rust,6)
 box(-32,19,64,15,30,50,rust,7).rotation.x=.19
 for(const x of [-32,24])box(x,-26,8,52,31,18,rust,4).rotation.x=-.32
 box(-19,-1,38,14,37,37,linen,6).rotation.x=.21
 for(let i=0;i<8;i++)mesh(leafShape,0x53483e,13*Math.sin(i*4),43+i*3.4,-4+(i-4)*.62,1.7,3,.6).rotation.z=i
}), () => itemShadow(309,335,105,109,2.4))
// Soft rectangular top on two timber slab legs.
furniture('lower-coffee-table', () => {
const coffee=box(275,439,47,122,30,40,honey,18)
coffee.scale.y=.12;coffee.position.y=32.4
for(const z of [461,531])box(283,z,31,8,2,28,honey,3)
}, () => {
 itemShadow(299,499,92,186,2.6)
})
// A digital piano sits beneath the high end of the open stair.
furniture('lower-piano', () => {
box(86,892,45,150,62,14,ink,2)
for(const z of [895,1033])box(88,z,37,5,0,62,ink)
box(108,896,21,141,76,2,white)
for(let j=0;j<50;j++)if(j%7!==2&&j%7!==6)box(108,898+j*2.8,12,1.5,78,2,ink)
})
// Balcony desk and adjustable chair
furniture('lower-office-desk', () => {
box(87,132,98,46,69,3,oak)
for(const x of [92,176]){box(x,151,5,6,0,69,ink);box(x,133,5,42,0,3,ink)}
box(120,141,32,23,72,2,ink,1)
disk(104,147,6,72,2,white);disk(104,147,.8,74,28,white)
box(103,146,23,2,101,2,white)
})
furniture('lower-office-chair', () => {
disk(137,211,3,5,36,ink)
for(let j=0;j<5;j++)placed(137,211,j*1.257,()=>{
 box(-2,0,4,26,5,3,ink);disk(0,24,3,0,5,ink)
})
box(114,189,46,43,39,7,stone,3)
box(114,227,46,6,42,48,ink,3).rotation.x=.1
box(117,230,40,4,49,38,stone,2).rotation.x=.1
for(const x of [115,155]){box(x,195,4,30,60,4,ink,2);box(x,216,3,3,45,15,ink)}
})
furniture('lower-outdoor-bench-1', () => placed(224,193,-Math.PI/2,()=>{
 for(const u of [-53,50])for(const v of [-22,20])box(u,v,4,4,0,54,oak)
 box(-54,-23,108,47,24,5,oak)
 box(-52,-23,104,45,29,8,0x819dae,4)
 box(-54,20,108,5,29,46,oak)
 for(const u of [-50,0])box(u,9,50,13,36,35,0x91aabc,6).rotation.x=.12
 for(const u of [-54,50]){
  box(u,-24,5,50,53,4,oak)
  for(let v=-17;v<20;v+=7)box(u,v,2,2,29,24,oak)
 }
}), () => itemShadow(224,193,86,150), 1, [0x91aabc])
furniture('lower-outdoor-table', () => {
box(289,151,50,84,33,5,0x996a46,2)
for(const z of [156,225])box(292,z,44,4,0,33,0x996a46)
})
furniture('lower-plant-stand', () => {
for(const y of [6,52,98]){
 box(450,144,28,100,y,3,white)
 for(const z of [165,213])plant(464,z,y+3,7,0x799494)
}
for(const z of [146,240])box(475,z,3,3,0,100,white)
})
start(1,FLOOR_END.upper)
wall(679,109,170,20,'back');windowFrame(594,111,85,1,42,ceil,'back')
box(849,110,141,18,0,39,white)
for(let x=850;x<990;x+=10)box(x,117,1.4,2,39,63,ink)
box(849,116,141,4,101,3,ink)
wall(838,129,11,261);wall(922,389,68,11);wall(727,409,119,8)
wall(727,417,8,278);wall(594,475,53,11);wall(721,475,6,11)
wall(735,687,30,8);wall(755,695,10,31);wall(755,801,10,262)
wall(765,866,10,125);wall(765,990,225,11)

wall(594,1138,63,10);wall(719,1138,46,10);wall(758,1148,7,199)
wall(856,1347,134,20,'front');windowFrame(594,1348,164,1,192,ceil,'front')
windowFrame(765,1348,91,1,11,ceil,'front')
staircase(true)
box(849,128,141,261,0,.9,stone)
// Washer and dryer seen through the black service door at 01:53.
const laundry=group()
parent=laundry
for(const y of [1,81]){
 box(851,162,65,57,y,80,chalk,2)
 mesh(cylinder,metal,884,y+36,220,22,3,22).rotation.x=Math.PI/2
 mesh(cylinder,ink,884,y+36,222,17,2,17).rotation.x=Math.PI/2
 box(891,219,19,1,y+66,8,ink)
}
parent=levels[1]
// Primary suite. From the service balcony the headboard is on the left,
// with a clear view through the glass to the bathroom on the far wall.
const suite=group(), overhead=group(), mirrors=group()
ceilings.push(overhead,mirrors)

function mirror(geo: T.BufferGeometry,x: number,y: number,z: number,angle: number){
 const m=new Reflector(geo,{textureWidth:640,textureHeight:640,color:0xb8bcbf,multisample:0})
 m.position.set(x-offset,y,z);m.rotation.y=angle;mirrors.add(m)
}
function glass(x: number,z: number,w: number,d: number,h: number){
 const m=box(x,z,w,d,1,h,white)
 m.material=new T.MeshPhysicalMaterial({color:0xc6dce1,transparent:true,opacity:.105,roughness:.1,depthWrite:false})
 m.castShadow=false
}
function tile(x: number,z: number,w: number,d: number,y: number,h: number,c: number,step: number,plane: 'floor' | 'wall'){
 box(x,z,w,d,y,h,c)
 const grout=plane==='floor'?0x98958f:0xb5b5b2
 if(plane==='floor'){
  for(let i=step;i<w;i+=step)box(x+i,z,.32,d,y+h,.1,grout)
  for(let i=step;i<d;i+=step)box(x,z+i,w,.32,y+h,.1,grout)
 }else{
  for(let i=step;i<w;i+=step)box(x+i,z-.1,.32,d,y,.1+h,grout)
  for(let i=step;i<h;i+=step)box(x,z-.1,w,d,y+i,.32,grout)
 }
}
parent=overhead
box(730,390,260,605,ceil,4,chalk)
box(765,861,225,129,ceil-10,10,plaster)
// Light oak cabinet fronts over the headboard, with a track beside the wardrobe.
box(946,415,44,214,153,ceil-153,birch)
for(let j=0;j<5;j++)box(945,415+j*42.8,2,42.4,153,ceil-153,birch,.4)
box(915,628,3,221,ceil-2,2,trim)
for(const z of [691,759,834]){
 disk(916.5,z,1,ceil-8,8,metal);disk(916.5,z,2.9,ceil-16,9,chalk)
 disk(916.5,z,2.4,ceil-16.1,.3,white).material=new T.MeshBasicMaterial({color:0xfffbec})
}
parent=suite
// Wardrobe to the side of the passage. Keep joinery cut down in plan view.
const wardrobe=group(levels[1])
parent=wardrobe
box(926,629,64,236,0,ceil,plaster)
for(let j=0;j<4;j++)box(924,630+59*j,2,58.5,1,ceil-2,chalk,.55)
box(924,629,66,2,0,ceil,chalk)
for(const z of [631,689,748,807])box(923.9,z,.2,.35,0,ceil,trim)
parent=suite
for(const z of [487,614]){
 mesh(sphere,white,945,125,z,5.8,5.8,5.8).material=new T.MeshBasicMaterial({color:0xfff9f0})
 box(946,z-3,7,6,122,6,white)
}
// Bedroom door, full length mirror and wall switches.
const bedroomDoor=group(suite)
parent=bedroomDoor
box(758,726,6,75,0,ceil,trim)
box(763,728,2,71,.5,199,plaster)
parent=suite
for(const z of [724,799])box(764,z,3,4,0,205,chalk)
box(764,724,3,79,201,5,chalk)
box(764,727,2,73,206,ceil-206,chalk)
parent=bedroomDoor
box(765,739,6,3,96,3,chrome);box(770,739,2,12,96,2,ink)
box(765,739,1,3,87,3,chrome)
parent=suite
box(765,697,1.5,22,36,151,ink)
mirror(new T.PlaneGeometry(21,150),767,111.5,708,Math.PI/2)
for(const y of [130,147])box(739,685,15,2,y,12,chalk,.7)
box(741,684,11,1,149,7,ink)
for(const x of [845,917])box(x,389,5,9,0,ceil,ink)
for(const y of [1,73,101,201,ceil-5])box(850,389,67,9,y,5,ink)
glass(850,393,67,1,ceil-1)
box(946,415,44,58,0,153,birch)
box(950,473,40,156,0,153,0x799997)
box(945,473,6,156,100,3,0x698786)
ac(793,427,0)
// Glass enclosure and tiled wet area
tile(775,865,215,125,.3,1,0x737573,10,'floor')
tile(775,988,215,2,1,193,0xeeeae5,10,'wall')
for(const x of [775,835,925,989])box(x,864,1,1.5,0,ceil-8,0xb3c6c6)
for(const y of [1,ceil-9])box(775,864,215,1.5,y,1.3,chrome)
for(const [a,b] of [[776,835],[836,925],[926,989]])glass(a,864,b-a,1,ceil-10)
glass(925,865,1,123,ceil-20)
box(925,864,1,123,1,1,chrome)
box(923,887,3,4,95,4,chrome)
for(const y of [36,172])box(922,864,5,2,y,4,chrome)
// Floating vanity and round mirror
box(778,948,122,40,24,4,birch,1)
box(839,946.9,.5,1.2,49,26,0x967c5e)
for(const x of [778,897])box(x,948,3,40,24,51,birch)
for(const x of [778,839.5])box(x,947,61,41,48,27,birch,.8)
box(777,946,124,42,75,3,chalk,.8)
box(835,950,51,29,78,15,white,2)
box(839,953,43,21,92.8,.5,metal,.2)
disk(861,983,1.6,78,27,chrome);box(882.5,969,3,15,108,3,chrome)
disk(880,955,3,93,9,ink);disk(880,955,1,102,3,ink)
for(const x of [851,873])box(x,951,17,24,28,15,ink,1)
mesh(cylinder,chrome,861,139,986,23,2,23).rotation.x=Math.PI/2
mirror(new T.CircleGeometry(22.3,64),861,139,984.8,Math.PI)
box(832,983,58,3,177,1,metal)
mesh(sphere,white,799,28,910,23,15,18)
box(775,894,22,32,10,28,white,4)
mesh(cylinder,white,800,38,910,25,3,18)
mesh(cylinder,trim,800,40,910,24,1,17)
mesh(cylinder,white,800,41.5,910,23,2,17)

disk(778,972,.45,140,ceil-150,ink);disk(778,972,1.5,134,7,ink)
// Bed, bedside tables and photos on the ledge
parent=levels[offset ? 1 : 0]
for(let i=0;i<6;i++){
 const z=503+i*17
 box(946,z,2,12,103,16+i%3*2,i%2?oak:ink)
 box(945,z+1,1,10,104,14+i%3*2,[0xb69a7e,0xb7c5ca,linen][i%3])
}
function bedroomTable(x: number,z: number,h: number){
 disk(x,z,17,h,2,chalk)
 for(let i=0;i<3;i++)disk(x+12*Math.cos(i*2.094),z+12*Math.sin(i*2.094),1.3,0,h,oak)
}
furniture('upper-bedside-table-1', () => bedroomTable(903,649,43))
furniture('upper-bedside-table-2', () => bedroomTable(883,657,35))
box(736,487,5,102,90,59,ink,1)
furniture('upper-primary-bed', () => {
box(771,475,181,153,5,25,linen,4)
box(770,474,182,155,29,22,white,7)
duvet(768,472,137,159,44,20,0xeeeae6)
box(890,472,15,159,59,6,chalk,3)
for(const z of [480,553]){
 const p=box(922,z,22,69,50,48,chalk,10)
 p.rotation.z=-.34;p.rotation.x=.07
}
}, () => {
 itemShadow(885,539,212,265)
})
parent=levels[1]
// Broad fill across the vanity and soft light on the wardrobe.
const bathLight=new T.PointLight(0xf0f6ff,3700,250)
bathLight.position.set(847-offset,144,901)
overhead.add(bathLight)

// 01:06–01:14. Louvered wall and a narrow clerestory over the tub.
const landing=group()
parent=landing
for(const x of [594,719]){
 const w=x===594?53:39
 box(x,1136,w,2,0,ceil,0xc2bcb2)
 for(let j=0;j<43;j++)box(x,1133,w-1,3,5+j*5.2,4.9,chalk)
 for(const y of [0,110,ceil-6])box(x,1132,w,4,y,6,chalk)
 box(x,1132,3,4,0,ceil,chalk)
}
box(647,1135,72,10,205,ceil-205,chalk)

const sharedBath=group(levels[1])
parent=sharedBath
// Narrow white vertical tiles, including the apron of the tub.
function flutedTile(x: number,z: number,w: number,h: number,angle: number){
 placed(x,z,angle,()=>{
  box(offset,0,w,1,0,h,0xf0efeb)
  for(let u=5;u<w;u+=5)box(offset+u,1,.26,.2,0,h,0xaca9a4)
  for(let v=24;v<h;v+=24)box(offset,1,w,.2,v,.26,0xaca9a4)
 })
}
const bathWalls=group()
parent=bathWalls
flutedTile(758,1347,164,192,Math.PI)
flutedTile(594,1347,199,ceil,Math.PI/2)
flutedTile(758,1148,199,ceil,-Math.PI/2)
parent=sharedBath
tile(596,1148,160,197,.2,1,stone,40,'floor')
box(597,1273,158,71,1,8,white)
for(const x of [597,749])box(x,1273,6,71,8,42,white,1)
for(const z of [1273,1338])box(603,z,146,6,8,42,white,1)
flutedTile(755,1273,158,47,Math.PI)
glass(598,1272,59,1,197)
parent=bathWalls
box(596,1305,42,3,188,3,chrome);disk(637,1306,9,185,3,chrome)
parent=sharedBath
// The walkthrough shows the toilet and vanity on the right as you enter.
toilet(722,1173,-Math.PI/2)
box(596,1195,42,76,24,55,white,1)
box(596,1194,43,78,79,4,white,1)
box(604,1203,28,58,83,1,trim,1)
box(638,1196,1,74,54,1,trim)
disk(601,1233,1.5,83,14,chrome);box(600,1232,11,2,96,2,chrome)
parent=bathWalls
box(596,1195,13,76,106,78,oak)
box(609,1196,1,74,121,62,0xb3c4c4)
box(596,1195,17,76,184,2,white).material=glow
parent=levels[offset ? 1 : 0]
furniture('upper-bath-mat', () => {
box(633,1186,55,79,1.3,.7,0x71979a)
})
const bathBottles=group()
parent=bathBottles
for(let i=0;i<6;i++)disk(606,1205+i*10,3,106,6+i%3*3,[0xc4a46e,linen,0x689790][i%3])
parent=levels[offset ? 1 : 0]
furniture('upper-hall-plant', () => plant(612,1113,0,13))
const hallStorage=group()
parent=hallStorage
box(594,887,15,58,143,3,chalk)
plant(602,908,146,6,0x935145)
// Looking up the hall at 01:31 the desk sits nearest the stairs.
furniture('upper-hall-storage-1', () => cabinet(615,522,68,188,Math.PI/2,chalk), undefined, .62)
furniture('upper-hall-storage-2', () => cabinet(615,591,68,188,Math.PI/2,chalk,true), undefined, .62)
furniture('upper-hall-storage-3', () => {
 cabinet(615,660,68,188,Math.PI/2,chalk)
 plant(616,670,191,7)
}, undefined, .62)
furniture('upper-hall-storage-4', () => {
 cabinet(728,710,41,113,0,chalk)
 plant(725,716,116,5,0x284948)
}, undefined, .62)
painting(735,696,133,36,45,0)
parent=levels[offset ? 1 : 0]
box(594,704,14,80,132,3,white)
for(let j=0;j<5;j++)box(596,716+j*11,10,9,135,12+j%3*3,j%2?trim:oak)
furniture('upper-hall-desk', () => {
box(594,698,46,94,69,3,birch)
for(const z of [700,786])box(597,z,39,3,0,69,white)
disk(609,770,6,72,2,chalk);disk(609,770,.9,74,29,chalk)
box(608,751,2,20,102,2,chalk)
disk(619,708,4,72,11,metal)
})
furniture('upper-hall-chair', () => {
for(const x of [644,675])for(const z of [724,758])disk(x,z,1.3,0,41,chrome)
box(640,720,40,42,41,5,stone,2)
box(677,720,5,42,41,40,stone,2)
}, () => {
 itemShadow(663,744,65,74)
})
// Plan numbers come from the two corner windows, independent of photo filenames.
// Room 1 faces +Z (the children's bath end), Room 2 faces -Z (service balcony).
const kidsShell=group(levels[1]), sage=0x93b0a6, rose=0xd6af9e
parent=kidsShell
function stripe(x: number,z: number,w: number,d: number,c: number){
 box(x,z,w,d,0,103,c)
 box(x-.2,z-.2,w+.4,d+.4,0,5,chalk)
}
box(679,129,159,.65,0,ceil,sage)
stripe(856,1346.25,134,.75,rose)
stripe(989.25,1001,.75,346,rose)
stripe(765,1148,.65,199,rose)
box(765,1346,91,1,0,11,rose);box(765,1345.8,91,1.2,0,5,chalk)
for(const [x,z,w] of [[594,119,85],[765,1348,91]]){
 box(x,z,w,4,102,3,dark);box(x,z,w,5,205,ceil-205,dark)
 box(x+w/2-1.5,z,3,4,105,101,dark)
}
// Close the doorways for the room perspectives. The cutaway still shows the openings.
box(594,128,244,347,ceil,3,chalk);box(765,1001,225,346,ceil,3,chalk)
const hallCeiling=box(594,128,396,1219,ceil+1,3,chalk)
// Continue the stairwell walls below the upper slab.
box(589,796,5,262,-260,260,chalk)
box(672,796,5,262,-260,260,chalk)
box(594,792,78,4,-260,260,chalk)
box(594,796,78,262,-264,4,stone)
const kidsDoors=group(kidsShell)
parent=kidsDoors
for(const [x,z,w] of [[647,475,74],[755,1062,74]]){
 const side=x===755
 box(x,z,side?9:w,side?w:9,0,ceil,plaster)
 box(x+1,z,side?9:w-2,side?w-1:8,0,198,chalk)
 box(x+(side?9:5),z+(side?8:-4),side?4:13,side?13:4,91,3,chrome)
}
parent=kidsShell
function ac(x: number,z: number,angle: number){
 const p=parent;parent=group();parent.position.set(x-offset,0,z);parent.rotation.y=angle
 box(offset-39,-9,78,18,191,29,chalk,2)
 box(offset-34,8.9,68,.5,193,5,trim,.15)
 box(offset-34,9,68,.35,192,1,ink)
 box(offset-8,9,16,.4,198,3,dark)
 parent=p
}
ac(926,1337,Math.PI);ac(828,199,-Math.PI/2)
// Ceiling fan and globe decorations
disk(730,222,1.3,214,19,dark);disk(730,222,8,208,9,dark)
for(let i=0;i<3;i++){
 const a=i*2*Math.PI/3+.4
 box(730+Math.cos(a)*31-24,222-Math.sin(a)*31-5,48,10,212,1,dark,.5).rotation.y=a
}
box(860,1345,10,1.2,80,7,chalk,.4)
box(864,1344,2,1,81,4,trim)
// Furniture shared by the upper cutaway and the two room perspectives
parent=levels[offset ? 1 : 0]
const kidsCabinets=group()
parent=kidsCabinets
for(const [x,z,w,d,n] of [[594,293,47,181,4],[765,1001,225,57,5]]){
 box(x,z,w,d,0,ceil,plaster)
 for(let i=0;i<n;i++){
   if(w>d)box(x+i*w/n,z+d,w/n-.55,1,6,ceil-6,chalk,.4)
   else box(x+w,z+i*d/n,1,d/n-.55,6,ceil-6,chalk,.4)
 }
}
parent=levels[offset ? 1 : 0]
// Room 2 now has a full-height green accent wall and a double bed.
const blueBed=0x506875
furniture('upper-green-room-bed', () => {
for(const x of [669,824])for(const z of [142,247])box(x,z,6,6,0,19,blueBed)
box(659,132,176,127,14,15,blueBed,2)
box(828,132,8,127,14,63,blueBed,3)
box(657,132,171,126,28,18,linen,7)
duvet(653,131,144,129,37,21,0xe6d9cc,true)
for(const z of [137,197])box(777,z,47,58,43,20,linen,9).rotation.z=.2
}, () => {
 itemShadow(744,196,216,159)
})
furniture('upper-green-room-table', () => {
disk(812,280,13,24,3,oak)
for(const x of [804,820])for(const z of [272,288])disk(x,z,1.4,0,24,oak)
})
furniture('upper-green-room-rug', () => {
disk(734,336,49,0,1.5,0xc9b4a0)
})
furniture('upper-green-room-cabinet', () => {
box(595,150,35,131,0,54,chalk,2)
for(const z of [153,196,239])box(630,z,1,40,5,44,plaster)
})
box(595,157,5,106,89,61,ink,1)
box(600,159,.5,102,91,57,0x182126)
// Pink storage bed, foot bench, dressing table and knitted pouf.
const dustyPink=0xe4c6b9
furniture('upper-pink-room-bed', () => {
box(898,1160,90,184,1,35,0xc8d3d0,1.5)
for(const z of [1162,1253]){
 box(896,z,2,90,3,27,0xc8d3d0,.65)
 mesh(leafShape,ink,895,19,z+45,2,2,2)
}
box(898,1338,90,6,35,40,0xc8d3d0,2)
box(898,1160,90,178,35,13,white,5)
duvet(897,1159,92,142,43,18,dustyPink)
box(897,1260,92,39,59,8,0xeaccc1,4)
box(905,1296,76,41,47,19,dustyPink,8)
}, () => {
 itemShadow(944,1253,145,252)
})
furniture('upper-pink-room-bench', () => {
box(928,1122,57,36,0,42,0xb5a49b,3)
box(926,1120,61,39,41,6,0xd5c3b9,3)
})
box(981,1203,8,62,119,3,chalk)
for(const z of [1209,1221,1233,1245])box(981,z,6,10,122,z%7+10,[0x73658b,0x6a9495,0xae6756,oak][(z-1209)/12])
furniture('upper-pink-room-pouf', () => {
for(let j=0;j<12;j++)disk(867,1296,21-Math.pow((j-5)/2.2,2),j*2.7,2.6,linen)
disk(867,1296,5,32,3,oak)
})
furniture('upper-pink-room-dressing-table', () => {
box(766,1185,40,114,0,72,chalk,2)
box(765,1183,42,118,72,3,chalk)
for(let j=0;j<9;j++)disk(779+j%3*6,1193+j*10,3,75,7+j%4*3,[rose,white,chrome][j%3])
})
// The two facades overlook trees. Paint an estimated canopy at a distance
// so the view shifts behind the glazing as the camera moves.
const exteriors: T.Object3D[]=[]
function streetView(){
 const el=document.createElement('canvas');el.width=1536;el.height=1024
 const c=el.getContext('2d')!,sky=c.createLinearGradient(0,0,0,1024)
 sky.addColorStop(0,'#a4cce1');sky.addColorStop(.51,'#edf6f7');sky.addColorStop(1,'#a5b586')
 c.fillStyle=sky;c.fillRect(0,0,1536,1024)
 let seed=41
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 for(let i=0;i<5;i++){
  const x=325*i,y=288+rand()*107
  c.fillStyle='#eae4d7';c.fillRect(x,y,310,465)
  for(let j=0;j<6;j++){
   c.fillStyle='#acbac0'
   for(let k=0;k<6;k++)c.fillRect(x+11+k*50,y+15+j*69,39,42)
   c.fillStyle='#fff9ea';c.fillRect(x-4,y+59+j*69,318,7)
  }
 }
 function crown(x:number,y:number,r:number,palette:string[]){
  for(let i=0;i<58;i++){
   const angle=rand()*Math.PI*2,d=rand()*r
   const a=x+Math.sin(angle)*d,b=y+Math.cos(angle)*d*.74
   c.fillStyle=palette[Math.floor(rand()*palette.length)]
   for(let j=0;j<17;j++){
    c.beginPath()
    c.ellipse(a+rand()*44-22,b+rand()*43-22,3+rand()*8,2+rand()*3,rand()*Math.PI,0,Math.PI*2)
    c.fill()
   }
  }
 }
 c.globalAlpha=.65
 for(let j=0;j<34;j++)crown(rand()*1536,454+rand()*515,124,['#7f9b71','#a9bd81','#b0b974','#6d8c68','#cf925b'])
 function branch(x:number,y:number,angle:number,len:number,width:number,depth:number){
  const a=x+Math.sin(angle)*len,b=y-Math.cos(angle)*len
  c.strokeStyle='#655e4e';c.lineWidth=width;c.lineCap='round'
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+a)/2+len*.09,(y+b)/2,a,b);c.stroke()
  if(depth){
   for(const sign of [-1,1])branch(a,b,angle+sign*(.23+rand()*.57),len*(.61+rand()*.21),width*.6,depth-1)
  }else crown(a,b,95,['#759354','#536f49','#b2bf66','#d1d889','#819e53'])
 }
 c.globalAlpha=.84
 branch(870,1052,-.04,290,40,5)
 branch(544,1060,-.49,323,32,5)
 const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace
 const material=new T.MeshBasicMaterial({map})
 for(const [i,level] of levels.entries()){
  const exterior=group(level)
  for(const side of [-1,1]){
   const plane=new T.Mesh(new T.PlaneGeometry(1780,1187),material)
   plane.rotation.y=side>0?Math.PI:0
   plane.position.set(281,i?75:211,side>0?1560:-105)
   exterior.add(plane)
  }
  exteriors.push(exterior)
 }
}
streetView()
// Grounding shadows remain visible even in the enclosed perspective views.
const shadowTile=document.createElement('canvas')
shadowTile.width=shadowTile.height=128
const ctx=shadowTile.getContext('2d')!,shade=ctx.createRadialGradient(64,64,0,64,64,64)
shade.addColorStop(0,'#33271880');shade.addColorStop(.65,'#33271845');shade.addColorStop(1,'#33271800')
ctx.fillStyle=shade;ctx.fillRect(0,0,128,128)
const soft=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowTile),transparent:true,depthWrite:false})
function shadow(g: T.Object3D,x: number,z: number,w: number,d: number,y=.4){
 const m=new T.Mesh(new T.PlaneGeometry(w,d),soft)
 m.rotation.x=-Math.PI/2;m.position.set(x,y,z);m.raycast=()=>{};g.add(m)
}
shadow(lower,366,1036,220,155)
shadow(suite,799-offset,910,64,63,1.6)
shadow(suite,847-offset,966,148,47,1.6)
shadow(suite,846-offset,962,122,25,28.2)
for(let i=0;i<13;i++)shadow(lower,119,748+i*24.8,120,48)
// Batch the repeated static parts (rails, leaves, tile lines) per parent.
// Movable walls, cutaway groups and individually hidden ceilings stay separate.
const solidMaterials=new Set(materials.values())
const batchMaterial=new T.MeshStandardMaterial({roughness:.83})
const dynamic=new Set([...walls.map(w=>w.m),...ceilings,hallCeiling])
function batchParts(g: T.Object3D){
 for(const child of g.children)if(child instanceof T.Group)batchParts(child)
 for(const geometry of [cube,cylinder,leafShape]){
  const parts=g.children.filter((m): m is T.Mesh<T.BufferGeometry,T.MeshStandardMaterial> =>
   m instanceof T.Mesh && m.geometry===geometry && !dynamic.has(m) &&
   solidMaterials.has(m.material) && m.castShadow)
  if(parts.length<8)continue
  const batch=new T.InstancedMesh(geometry,batchMaterial,parts.length)
  parts.forEach((m,i)=>{
   m.updateMatrix()
   batch.setMatrixAt(i,m.matrix)
   batch.setColorAt(i,m.material.color)
   g.remove(m)
  })
  batch.castShadow=batch.receiveShadow=true
  g.add(batch)
 }
}
for(const level of levels)batchParts(level)
function surface(index: number){
 const tile=document.createElement('canvas');tile.width=tile.height=1024
 const ctx=tile.getContext('2d')!;ctx.fillStyle=['#bcbab7','#daba94','#996c50'][index];ctx.fillRect(0,0,1024,1024)
 let seed=35;function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const cols=index?21:5,unit=1024/cols
 for(let i=0;i<cols;i++){
   const h=index?512:unit
   for(let j=index?-1:0;j<(index?2:5);j++){
     const x=i*unit,y=j*h+(index?i%3*170:0)
     ctx.fillStyle='rgba(60,31,17,'+rand()*(index?.13:.04)+')';ctx.fillRect(x,y,unit,h)
     ctx.strokeStyle=index?'#614b3c45':'#fff8edaa';ctx.lineWidth=index?1:2;ctx.strokeRect(x,y,unit,h)
     if(index)for(let k=0;k<140;k++){
       ctx.fillStyle='rgba(95,56,15,'+rand()*.065+')';ctx.fillRect(x+rand()*unit,y+rand()*h,rand()*2,rand()*125)
     }
   }
 }
 const map=new T.CanvasTexture(tile);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 return map
}
const finishes=[0,1,2].map(surface)

return {
 renderer, renderModel, scene, skyLight, daylight, sun, walls, floors, finishes, levels, ceilings,
 template, bedroomDoor, kidsDoors, hallCeiling, kidsShell, exteriors, entryPlants, officeGlass,
 landing, bathBottles, bathWalls, hallStorage, laundry, kidsCabinets, suite, wardrobe,
 dispose() {
  const geometries = new Set<T.BufferGeometry>()
  const mats = new Set<T.Material>(materials.values())
  const maps = new Set<T.Texture>(finishes)
  for (const root of [scene, contactScene, ...Array.from(templates.values(), value => value.origin)]) root.traverse(object => {
   if (object instanceof Reflector) object.dispose()
   if (object instanceof T.InstancedMesh) object.dispose()
   if (!(object instanceof T.Mesh)) return
   geometries.add(object.geometry)
   const material: T.Material & {map?: T.Texture | null} = object.material
   mats.add(material)
   if (material.map) maps.add(material.map)
  })
  geometries.forEach(geometry => geometry.dispose())
  mats.forEach(material => material.dispose())
  maps.forEach(map => map.dispose())
  depthTexture.dispose()
  sun.shadow.dispose()
  modelTarget.dispose()
  renderer.dispose()
 }
}
}
