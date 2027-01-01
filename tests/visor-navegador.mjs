// scripts/turno.sh node tests/visor-navegador.mjs [la-femu | casos | movil | escritorio]   (sin parte: todas, minuto y medio)
import { casosMovil } from './visor-casos.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { proyectos } from './plano-proyectos.mjs';
const { datos } = proyectos.find(p => p.entrada.id === 'nelson-mandela');

const parte=process.argv[2], toca=nombre=>!parte || parte===nombre;
await mkdir('capturas',{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try {
  await server.listen();
  const url=server.resolvedUrls.local[0]+'nelson-mandela/';
  // Con la gráfica de verdad: por software cada fotograma tarda tanto que los toques caducan.
  browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle='+(process.platform==='darwin'?'metal':'vulkan')]});
  // La Femu: el plano del visor y las medidas entre paredes, con y sin 3D.
  if (toca('la-femu')) {
    const { datos: femu } = proyectos.find(p => p.entrada.id === 'la-femu');
    const pagina = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    pagina.setDefaultTimeout(8000);
    const errores = [];
    pagina.on('pageerror', e => errores.push(e.message));
    await pagina.goto(server.resolvedUrls.local[0] + 'la-femu/');
    await pagina.evaluate(async () => { await visor.listo; visor.irA('plano'); });
    assert.equal(await pagina.evaluate(() => visor.estado().modo), 'plano');
    assert.equal(await pagina.locator('#plano2d polygon.pl-espacio').count(), femu.espacios.length);
    await pagina.locator('#medir').tap();
    for (const [direccion, x, y, metros] of [['ancho', 6.7, -2.1, 4.889], ['fondo', 6.7, -2.1, 2.705], ['ancho', 8.2, -3, 1.101]]) {
      await pagina.selectOption('#direccion', direccion);
      const q = await pagina.evaluate(([x, y]) => {
        const p = new DOMPoint(x * 100, y * 100).matrixTransform(document.querySelector('#plano2d .pl-svg').getScreenCTM());
        return [p.x, p.y];
      }, [x, y]);
      await pagina.touchscreen.tap(...q);
      const m = await pagina.evaluate(() => { const { a, b } = visor.estado().medidas.at(-1); return visor.medir(a, b).metros; });
      assert.ok(Math.abs(m - metros) < 0.02, `${direccion} en (${x}, ${y}): ${m}`);
    }
    await pagina.screenshot({ path: 'capturas/visor-la-femu-medidas.png' });
    assert.deepEqual(errores, []);
    await pagina.close();
    console.log('La Femu OK');
  }
  if (toca('casos')) await casosMovil(browser,url);
  for (const movil of [true,false]) {
    if (!toca(movil?'movil':'escritorio')) continue;
    const viewport=movil?{width:360,height:640}:{width:1280,height:800};
    const pagina=await browser.newPage({viewport,isMobile:movil,hasTouch:movil,deviceScaleFactor:movil?3:1});
    const errores=[];
    pagina.on('console',m=>{if(m.type()==='error') errores.push(m.text());});
    pagina.on('pageerror',e=>{errores.push(e.stack); console.error(e);});
    pagina.on('request',r=>{if(!r.url().startsWith(server.resolvedUrls.local[0]) && !r.url().startsWith('data:')) errores.push(r.url());});
    const pulsar=selector=>pagina.locator(selector)[movil?'tap':'click']({timeout:4000});
    const tocar=(x,y)=>movil?pagina.touchscreen.tap(x,y):pagina.mouse.click(x,y);
    const estado=()=>pagina.evaluate(()=>visor.estado());
    const foto=async nombre=>{
      await pagina.waitForTimeout(380);
      await pagina.screenshot({scale:'css',path:'capturas/visor-'+(movil?'movil':'escritorio')+'-'+nombre+'.png'});
    };
    await pagina.goto(url);
    await pagina.evaluate(()=>window.visor.listo);
    assert.equal((await estado()).modo,'paseo');
    assert.deepEqual(await pagina.locator('button:visible').evaluateAll(bs=>
      bs.filter(b=>!b.textContent.trim() && !b.getAttribute('aria-label')).map(b=>b.id)),[]);
    const aviso=pagina.locator('#aviso');
    assert.equal(await aviso.innerText(),datos.exterior.aviso);
    await foto('paseo');
    if (movil) {
      await pagina.setViewportSize({width:640,height:360}); await foto('paseo-horizontal');
      await pagina.setViewportSize(viewport);
      await pagina.waitForFunction(()=>document.querySelector('#vista').width===Math.floor(innerWidth*visor.estado().ratio));
    }
    const cuadros=(await estado()).fotogramas;
    await pagina.waitForFunction(()=>document.querySelector('#aviso').ariaExpanded==='false',null,{timeout:6500});
    assert.equal(await aviso.innerText(),'Exterior recreado');
    assert.equal((await estado()).fotogramas,cuadros);
    assert.ok((await estado()).msPorFotograma>0);
    if (movil) assert.ok((await estado()).ratio<=1.5);
    await pulsar('#aviso'); assert.equal(await aviso.innerText(),datos.exterior.aviso);
    await pulsar('#aviso'); assert.equal(await aviso.innerText(),'Exterior recreado');
    await foto('exterior');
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
    assert.equal(await pagina.locator('#lugar span').innerText(),'Maqueta');
    assert.equal(await aviso.isVisible(),false);
    const rotulo='#rotulos button:visible >> nth=0';
    if (movil) {
      assert.equal(await pagina.locator('#rotulos .cifra:visible').count(),0);
      assert.ok(await pagina.locator('#rotulos button:visible').evaluateAll(bs=>bs.every(b=>
        b.offsetWidth>=44 && b.offsetHeight>=44 && parseFloat(getComputedStyle(b).fontSize)>=11)));
      await pagina.setViewportSize({width:640,height:360}); await foto('maqueta-horizontal');
      assert.equal(await pagina.locator('#rotulos button:visible').count(),datos.espacios.filter(e=>!e.parteDe).length);
      await pagina.setViewportSize(viewport);
      await pagina.waitForFunction(()=>document.querySelector('#vista').width===Math.floor(innerWidth*visor.estado().ratio));
      await pulsar(rotulo);
      assert.equal(await pagina.locator('#rotulos .cifra:visible').count(),1);
      await foto('maqueta-superficie');
    }
    await pulsar(rotulo);
    assert.equal((await estado()).modo,'paseo');
    for (const e of datos.espacios.filter(e=>!e.parteDe)) {
      await pulsar('#maqueta'); await pulsar('#lugar'); await pulsar('#contenido [data-espacio="'+e.id+'"]');
      const s=await estado(); assert.equal(s.modo,'paseo'); assert.equal(s.espacio,e.id);
      if (e.exterior) {
        await foto('terraza');
        assert.equal(await aviso.innerText(),'Exterior recreado');
      }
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
    assert.equal(await pagina.locator('#cota').innerText(),'2,86 m');
    assert.equal(await pagina.locator('#lectura strong').count(),0);
    assert.match(await pagina.locator('#lectura').innerText(),/±.*Plano/);
    await pagina.selectOption('#direccion','libre');
    await tocar(x-35,y*1.41); await tocar(x+35,y*1.41);
    assert.equal((await estado()).medidas.length,3);
    await pulsar('#menu'); await pulsar('#abrir-superficies'); await foto('superficies');
    await pagina.keyboard.press('Escape');
    await pagina.waitForSelector('#menu:focus');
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
    await pagina.waitForSelector('#panel',{state:'hidden'});
    await pagina.goto(url+'?limpio');
    await pagina.evaluate(async()=>{await visor.listo; visor.ponerCamara({p:[1.9,3.35,1.55],R:[[1,0,0],[0,0,-1],[0,-1,0]],fovVertical:70});});
    assert.equal(await pagina.locator('#interfaz').isVisible(),false);
    await foto('limpio');
    const enlace=await pagina.evaluate(async()=>{
      const { cargar }=await import('/src/visor/modulos.js');
      const { crearAlmacen }=await cargar('propuestas');
      const a=crearAlmacen('nelson-mandela');
      const previa=a.lista()[0];
      return a.enlace({...previa,nombre:'Distribución del salón',notas:'Comprobar el ancho de la pared antes de elegir el sofá.',
        medidas:[{a:[0,2,0],b:[2.856,2,0],nota:'Ancho'}],
        vistas:[{nombre:'Entrada',modo:'plano',camara:{p:[1,2,1.55],rumbo:0,cabeceo:0}}],cambios:[{tipo:'prueba'}]},location.origin+location.pathname);
    });
    if (movil) await pagina.setViewportSize(viewport);
    await pagina.goto(enlace); await pagina.evaluate(()=>visor.listo);
    assert.equal((await estado()).medidas.length,1);
    assert.equal((await estado()).modo,'plano');
    assert.equal(await pagina.locator('#titulo').innerText(),'Propuesta recibida');
    assert.equal(await pagina.locator('#contenido h2').first().textContent(),'Distribución del salón');
    assert.match(await pagina.locator('#contenido').innerText(),/1 medida · 1 vista/);
    assert.equal(await pagina.locator('#panel input:visible').count(),0);
    await foto('propuesta');
    await pulsar('#guardar-copia');
    assert.match(await pagina.locator('#contenido').innerText(),/Copia guardada/);
    const copias=await pagina.evaluate(async()=>{
      const {crearAlmacen}=await import('/src/propuestas/index.js');
      return crearAlmacen('nelson-mandela').lista();
    });
    assert.equal(copias.length,2);
    assert.notEqual(copias[0].id,copias[1].id);
    assert.equal(copias[1].nombre,'Prueba');
    assert.deepEqual(copias[0].cambios,[{tipo:'prueba'}]);
    assert.match(copias[0].notas,/elegir el sofá/);
    await pagina.evaluate(async()=>{
      const {crearAlmacen}=await import('/src/propuestas/index.js');
      const a=crearAlmacen('nelson-mandela');
      location.href=a.enlace({...a.lista()[0],nombre:'<b>Salón</b>',vistas:[]},location.href);
    });
    await pagina.waitForFunction(()=>document.querySelector('#contenido h2')?.textContent==='<b>Salón</b>');
    assert.equal(await pagina.locator('#contenido h2 b').count(),0);
    assert.match(await pagina.locator('#contenido').innerText(),/1 medida · 0 vistas/);
    await pagina.goto(url+'?prueba#p=invalido'); await pagina.evaluate(()=>visor.listo);
    assert.match(await pagina.locator('#contenido').innerText(),/no es válido/);
    await pagina.keyboard.press('Escape'); await pagina.waitForSelector('#menu:focus');
    if (movil) {
      // Simular una pantalla a 25 Hz durante un tramo en movimiento.
      const inicial=(await estado()).ratio;
      await pagina.evaluate(()=>{
        const raf=window.requestAnimationFrame.bind(window), inicio=performance.now();
        let previo, ahora=inicio;
        window.requestAnimationFrame=fn=>raf(t=>{
          if (t!==previo) { previo=t; ahora+=40; }
          fn(ahora);
        });
        visor.irA('recorrido');
      });
      await pagina.waitForFunction(r=>visor.estado().ratio<r,inicial,{timeout:8000});
      assert.ok((await estado()).msPorFotograma>=39);
    }
    await pagina.emulateMedia({reducedMotion:'reduce'});
    await pulsar('#recorrido'); await pulsar('#siguiente');
    assert.deepEqual((await estado()).camara.p.slice(0,2),datos.recorrido[1].en);
    assert.equal(await pagina.locator('#visor').evaluate(n=>n.getAnimations().length),0);
    await pagina.evaluate(()=>document.querySelector('#vista').dispatchEvent(new Event('webglcontextlost')));
    assert.equal((await estado()).modo,'plano');
    await pagina.route(/\/src\/(visor\/provisional\/escena|escena\/index)\.js/,r=>
      r.fulfill({contentType:'text/javascript',body:'export function crearEscena(){throw Error()}'}));
    await pagina.goto(url+'?escena'); await pagina.evaluate(()=>visor.listo);
    assert.equal((await estado()).hay3D,false);
    assert.equal((await estado()).modo,'plano');
    assert.ok(await pagina.locator('#sin3d').isVisible());
    await pagina.unrouteAll();
    await pagina.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(tipo,...args) {
        return tipo==='webgl2'?null:get.call(this,tipo,...args);
      };
    });
    await pagina.goto(url);
    await pagina.evaluate(()=>visor.listo);
    await pagina.evaluate(async()=>{
      const {crearAlmacen}=await import('/src/propuestas/index.js');
      const a=crearAlmacen('nelson-mandela'), p=a.lista()[0];
      p.vistas[0].modo='maqueta';
      location.href=a.enlace(p,location.href);
    });
    await pagina.waitForSelector('#guardar-copia');
    assert.equal((await estado()).modo,'plano');
    assert.match(await pagina.locator('#contenido').innerText(),/necesita el 3D/);
    await pulsar('#cerrar');
    assert.ok(await pagina.locator('#sin3d').isVisible());
    assert.ok(await pagina.locator('#plano2d svg').first().isVisible());
    await pagina.evaluate(()=>visor.irA('maqueta'));
    assert.equal((await estado()).modo,'plano');
    await foto('sin-3d');
    await pulsar('#menu'); await pulsar('#abrir-superficies');
    assert.ok(await pagina.locator('#contenido table').isVisible());
    await pulsar('#cerrar');
    await pulsar('#menu'); await pulsar('#abrir-propuestas');
    await pulsar('#contenido button:has-text("Ver mis propuestas")');
    assert.equal(await pagina.locator('#propuestas li').count(),2);
    await pulsar('#propuestas li:first-child .pr-btn--acento');
    assert.equal((await estado()).medidas.length,1);
    await pulsar('#menu'); await pulsar('#abrir-exportar');
    assert.equal(await pagina.locator('#contenido button').count(),2);
    for (const tipo of ['DXF','PDF']) {
      const [descarga]=await Promise.all([pagina.waitForEvent('download',{timeout:6000}),pulsar('#contenido button:has-text("'+tipo+'")')]);
      const bytes=await readFile(await descarga.path());
      assert.match(bytes.toString('latin1',0,300),tipo==='PDF'?/%PDF/:/SECTION/);
      await descarga.delete();
    }
    await pagina.close();
    assert.deepEqual(errores,[]);
    console.log(viewport,'OK');
  }
} finally {
  await browser?.close();
  await server.close();
}
