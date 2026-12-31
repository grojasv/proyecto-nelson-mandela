// scripts/turno.sh node tests/visor-navegador.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import datos from '../proyectos/nelson-mandela/piso.json' with {type:'json'};

await mkdir('capturas',{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try {
  await server.listen();
  const url=server.resolvedUrls.local[0]+'nelson-mandela/';
  browser=await chromium.launch({channel:'chrome',headless:true});
  for (const movil of [true,false]) {
    const viewport=movil?{width:360,height:640}:{width:1280,height:800};
    const pagina=await browser.newPage({viewport,isMobile:movil,hasTouch:movil,deviceScaleFactor:1});
    const errores=[];
    pagina.on('console',m=>{if(m.type()==='error') errores.push(m.text());});
    pagina.on('pageerror',e=>{errores.push(e.stack); console.error(e);});
    pagina.on('request',r=>{if(!r.url().startsWith(server.resolvedUrls.local[0]) && !r.url().startsWith('data:')) errores.push(r.url());});
    const pulsar=selector=>pagina.locator(selector)[movil?'tap':'click']({timeout:4000});
    const tocar=(x,y)=>movil?pagina.touchscreen.tap(x,y):pagina.mouse.click(x,y);
    const estado=()=>pagina.evaluate(()=>visor.estado());
    const foto=async nombre=>{
      await pagina.waitForTimeout(380);
      await pagina.screenshot({path:'capturas/visor-'+(movil?'movil':'escritorio')+'-'+nombre+'.png'});
    };
    await pagina.goto(url);
    await pagina.evaluate(()=>window.visor.listo);
    assert.equal((await estado()).modo,'paseo');
    await foto('paseo');
    await pulsar('#entendido');
    await pulsar('#plegar'); await pulsar('#plegar');
    const x=viewport.width/2,y=viewport.height/2;
    if (movil) {
      const cdp=await pagina.context().newCDPSession(pagina);
      const gesto=async (x,y,dx,dy)=>{
        for (const [type,touchPoints] of [['touchStart',[{x,y}]],['touchMove',[{x:x+dx,y:y+dy}]],['touchEnd',[]]]) {
          await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
          await pagina.waitForTimeout(100);
        }
      };
      const r=await pagina.locator('#palanca').boundingBox();
      const p=(await estado()).camara.p;
      await gesto(r.x+r.width/2,r.y+r.height/2,0,-28);
      assert.notDeepEqual((await estado()).camara.p,p);
      const rumbo=(await estado()).camara.rumbo;
      await gesto(x,y,46,8);
      assert.notEqual((await estado()).camara.rumbo,rumbo);
    } else {
      const p=(await estado()).camara.p;
      await pagina.keyboard.down('w'); await pagina.waitForTimeout(300); await pagina.keyboard.up('w');
      assert.notDeepEqual((await estado()).camara.p,p);
    }
    await pulsar('#muebles'); assert.equal((await estado()).muebles,false);
    await pagina.evaluate(()=>visor.ponerCamara({p:[1.428,4.6,1.55],R:[[1,0,0],[0,0,-1],[0,-1,0]],fovVertical:78}));
    const origen=(await estado()).camara.p;
    await tocar(x,y*1.52);
    await pagina.waitForFunction(p=>visor.estado().camara.p[1]<p[1]-.08,origen,{timeout:3500});
    await pulsar('#muebles'); assert.equal((await estado()).muebles,true);
    await pulsar('#maqueta'); await foto('maqueta');
    assert.equal((await estado()).modo,'maqueta');
    assert.equal(await pagina.locator('#rotulos button:visible').count(),datos.espacios.filter(e=>!e.parteDe).length);
    await pulsar('#rotulos button:visible >> nth=0');
    assert.equal((await estado()).modo,'paseo');
    for (const e of datos.espacios.filter(e=>!e.parteDe)) {
      await pulsar('#maqueta'); await pulsar('#lugar'); await pulsar('#contenido [data-espacio="'+e.id+'"]');
      const s=await estado(); assert.equal(s.modo,'paseo'); assert.equal(s.espacio,e.id);
      if (e.exterior) await foto('terraza');
    }
    await pulsar('#recorrido'); await pulsar('#pausa');
    assert.equal((await estado()).pausa,true);
    await pulsar('#siguiente'); assert.equal((await estado()).paso,1);
    await pulsar('#anterior'); await foto('recorrido');
    await tocar(x,y); assert.equal((await estado()).modo,'paseo');
    await pulsar('#plano'); assert.equal((await estado()).modo,'plano');
    await foto('plano');
    await pulsar('#medir');
    await pagina.selectOption('#direccion','ancho');
    const enPlano=(x,y)=>pagina.evaluate(([x,y])=>{
      const svg=document.querySelector('#plano2d svg');
      const escala = svg.querySelector('polygon[data-espacio]') ? 100 : 1;
      const q = new DOMPoint(x*escala,y*escala).matrixTransform(svg.getScreenCTM());
      return [q.x,q.y];
    },[x,y]);
    await tocar(...await enPlano(1.5,2));
    await foto('plano-medida');
    const lectura=await pagina.locator('#lectura').innerText();
    assert.match(lectura,/2,86 m/); assert.match(lectura,/±\d+ cm/); assert.match(lectura,/Plano/);
    await pagina.selectOption('#direccion','horizontal');
    await tocar(...await enPlano(1,2.4));
    await tocar(...await enPlano(2,2.6));
    const ultima=(await estado()).medidas.at(-1);
    assert.equal((await estado()).medidas.length,2);
    assert.equal(ultima.a[1],ultima.b[1]);
    await pulsar('#deshacer');
    await pulsar('#lista'); await pagina.fill('#contenido input','Ancho');
    await pulsar('#contenido article button'); assert.equal((await estado()).medidas.length,0);
    await pulsar('#contenido button:first-child'); assert.equal((await estado()).medidas[0].nota,'Ancho');
    await pulsar('#cerrar');
    await pulsar('#paseo'); await pulsar('#muebles');
    await pagina.evaluate(()=>visor.ponerCamara({p:[1.428,4.6,1.55],R:[[1,0,0],[0,0,-1],[0,-1,0]],fovVertical:78}));
    await pulsar('#medir');
    await pagina.selectOption('#direccion','ancho');
    await tocar(x,y+.23*y*2);
    await foto('medida');
    assert.match(await pagina.locator('#lectura').innerText(),/2,86 m/);
    await pagina.selectOption('#direccion','libre');
    await tocar(x-35,y*1.41); await tocar(x+35,y*1.41);
    assert.equal((await estado()).medidas.length,3);
    await pulsar('#menu'); await pulsar('#abrir-superficies'); await foto('superficies');
    await pulsar('#cerrar');
    await pulsar('#menu'); await pulsar('#abrir-propuestas');
    if (await pagina.locator('#propuestas input[type=text]').count()) {
      await pagina.locator('#propuestas input[type=text]').first().fill('Prueba');
      await pagina.locator('#propuestas .pr-btn--acento').first().click();
      assert.equal(await pagina.locator('#propuestas li').count(),1);
    }
    await pulsar('#cerrar');
    if (movil) {
      await pagina.setViewportSize({width:640,height:360}); await foto('horizontal');
    }
    await pagina.goto(url+'?limpio');
    await pagina.evaluate(async()=>{await visor.listo; visor.ponerCamara({p:[1.9,3.35,1.55],R:[[1,0,0],[0,0,-1],[0,-1,0]],fovVertical:70});});
    assert.equal(await pagina.locator('#interfaz').isVisible(),false);
    await foto('limpio');
    const enlace=await pagina.evaluate(async()=>{
      const { cargar }=await import('/src/visor/modulos.js');
      const { crearAlmacen }=await cargar('propuestas');
      const a=crearAlmacen('nelson-mandela');
      if (!a.enlace) return null;
      return a.enlace({formato:'propuesta/1',proyecto:'nelson-mandela',nombre:'<b>Salón</b>',notas:'Prueba',
        medidas:[{a:[0,2,0],b:[2.856,2,0],nota:'Ancho'}],vistas:[],cambios:[]},location.origin+location.pathname);
    });
    if (enlace) {
      await pagina.goto(enlace); await pagina.evaluate(()=>visor.listo);
      assert.equal((await estado()).medidas.length,1);
      assert.equal((await estado()).modo,'plano');
      assert.equal(await pagina.locator('#contenido h2').textContent(),'<b>Salón</b>');
      await foto('propuesta');
    }
    await pagina.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(tipo,...args) {
        return tipo==='webgl2'?null:get.call(this,tipo,...args);
      };
    });
    await pagina.goto(url);
    await pagina.evaluate(()=>visor.listo);
    assert.match(await pagina.locator('#carga').textContent(),/WebGL/);
    await pagina.close();
    assert.deepEqual(errores,[]);
    console.log(viewport,'OK');
  }
} finally {
  await browser?.close();
  await server.close();
}
