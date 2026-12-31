import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import datos from '../proyectos/nelson-mandela/piso.json' with {type:'json'};

// Se ejecuta dentro del mismo turno y con una sola página abierta.
export async function casosMovil(browser,url) {
  const pagina=await browser.newPage({viewport:{width:360,height:640},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const errores=[];
  pagina.on('pageerror',e=>errores.push(e.message));
  pagina.setDefaultTimeout(15000);
  const pulsar=selector=>pagina.locator(selector).tap();
  const estado=()=>pagina.evaluate(()=>visor.estado());
  const listo=()=>pagina.evaluate(()=>visor.listo);
  const foto=async nombre=>{
    await pagina.waitForTimeout(180);
    await pagina.screenshot({path:'capturas/visor-'+nombre+'.png'});
  };
  const atras=async()=>{
    await pagina.goBack();
    await pagina.waitForSelector('#panel',{state:'hidden'});
    assert.equal(new URL(pagina.url()).pathname,new URL(url).pathname);
  };
  const menu=async id=>{await pulsar('#menu'); await pulsar('#abrir-'+id);};

  // Demorar la promesa sin sustituir el modelo ni su carga de recursos.
  await pagina.route(/\/src\/escena\/index\.js$/,r=>r.fulfill({contentType:'text/javascript',body:`
    import { crearEscena as crear } from '/src/escena/index.js?real';
    window.arranques=0;
    export async function crearEscena(...args) {
      if (++window.arranques<=4) throw new Error('sin escena');
      const escena=await crear(...args);
      const poner=escena.ponerMuebles;
      escena.ponerMuebles=async si=>{
        await poner(si);
        if (!si) await new Promise(resolve=>window.terminarMuebles=resolve);
      };
      return escena;
    }
  `}));
  // La escena no arranca cuatro veces: tres al entrar y una al reintentar.
  // Además, un archivo suelto falla dos veces: se repite solo ese, sin volver a empezar.
  let intentos=0;
  await pagina.route('**/escena/planta.bin',r=>++intentos<=2
    ? r.fulfill({contentType:'text/html',body:'error'}) : r.continue());
  await pagina.goto(url); await listo();
  assert.equal(await pagina.evaluate(()=>window.arranques),3);
  assert.equal((await estado()).modo,'plano');
  assert.match(await pagina.innerText('#sin3d'),/descargar/);
  await foto('reintentar');
  const inicio=await pagina.evaluate(()=>performance.timeOrigin);
  await pulsar('#reintentar');
  await pagina.waitForFunction(()=>visor.estado().hay3D);
  assert.equal(await pagina.evaluate(()=>window.arranques),5);
  assert.equal(intentos,3);
  assert.equal(await pagina.evaluate(()=>performance.timeOrigin),inicio);
  assert.equal((await estado()).modo,'paseo');
  await pulsar('#muebles');
  await pagina.waitForSelector('#cargandoMuebles:visible');
  assert.equal(await pagina.isDisabled('#muebles'),true);
  await pagina.evaluate(()=>window.terminarMuebles());
  await pagina.waitForSelector('#cargandoMuebles',{state:'hidden'});
  await pulsar('#muebles');
  await pulsar('#maqueta');
  await pagina.waitForFunction(()=>document.querySelector("#rotulos button").style.transform);
  const cdp=await pagina.context().newCDPSession(pagina);
  const dedos=async (type,touchPoints)=>{
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await pagina.waitForTimeout(70);
  };
  const etiqueta=async()=>{
    const r=await pagina.locator('#rotulos button[title="Salón comedor"]').boundingBox();
    return {x:r.x+r.width/2,y:r.y+r.height/2,id:1};
  };
  const antes=(await estado()).camara;
  let p=await etiqueta();
  await dedos('touchStart',[p]);
  await dedos('touchMove',[{...p,x:p.x+60}]);
  await dedos('touchEnd',[]);
  assert.notEqual((await estado()).camara.rumbo,antes.rumbo);
  assert.equal(await pagina.locator('#rotulos .cifra:visible').count(),0);
  p=await etiqueta();
  await dedos('touchStart',[p,{...p,x:p.x+60,id:2}]);
  await dedos('touchMove',[p,{...p,x:p.x+105,id:2}]);
  await dedos('touchEnd',[]);
  assert.equal((await estado()).modo,'maqueta');
  assert.ok((await estado()).camara.distancia<antes.distancia);
  await pulsar('#centrar');
  await pulsar('#paseo');
  await pulsar('#menu'); await atras();
  await menu('ayuda'); await atras();

  for (const [width,height] of [[390,844],[640,360]]) {
    await pagina.setViewportSize({width,height});
    for (const e of datos.espacios.filter(e=>!e.parteDe)) {
      await pulsar('#lugar'); await pulsar('#contenido [data-espacio="'+e.id+'"]');
      const s=await estado();
      assert.equal(s.espacio,e.id);
      const parada=datos.recorrido.find(q=>q.espacio===e.id);
      const [x,y]=parada?.mira ?? datos.recorrido.find(q=>q.espacio==='estar').en;
      assert.ok(Math.abs(s.camara.rumbo-Math.atan2(x-s.camara.p[0],s.camara.p[1]-y))<1e-10);
      await foto(width+'-'+e.id);
    }
  }
  await pagina.setViewportSize({width:360,height:640});
  await pulsar('#medir');
  await pulsar('#lugar'); await pulsar('#contenido [data-espacio="estar"]');
  assert.equal(await pagina.getAttribute('#medir','aria-pressed'),'true');
  await pagina.selectOption('#direccion','fondo');
  await pagina.touchscreen.tap(180,420);
  assert.match(await pagina.innerText('#lectura'),/balconera/);
  await foto('fondo-3d');
  assert.ok(await pagina.isVisible('#trazos line'));
  await pulsar('#deshacer'); await pulsar('#plano');
  const tocarSalon=async(fondo)=>{
    const [x,y]=await pagina.evaluate(fondo=>{
      const svg=document.querySelector('#plano2d svg');
      const q=new DOMPoint(150,fondo).matrixTransform(svg.getScreenCTM());
      return [q.x,q.y];
    },fondo);
    await pagina.touchscreen.tap(x,y);
  };
  await tocarSalon(450); await pagina.waitForSelector('.pl-ficha:visible');
  await pagina.goBack(); await pagina.waitForSelector('.pl-ficha',{state:'hidden'});
  await pulsar('#medir'); await pagina.selectOption('#direccion','fondo');
  await tocarSalon(200);
  const lectura=await pagina.innerText('#lectura');
  assert.match(lectura,/8,03 m/); assert.match(lectura,/balconera.*Cocina/);
  assert.doesNotMatch(lectura,/Vertical|Horizontal|altura/);
  await foto('fondo-plano');
  await pulsar('#lista'); await pagina.fill('#contenido input','Fondo');
  await atras();
  const borrador=(await estado()).medidas;
  await pagina.reload(); await listo();
  assert.deepEqual((await estado()).medidas,borrador);
  assert.equal((await estado()).modo,'plano');
  assert.equal(await pagina.getAttribute('#medir','aria-pressed'),'true');
  await pulsar('#lista');
  await pulsar('#contenido button:has-text("Vaciar borrador")');
  assert.deepEqual((await estado()).medidas,[]);
  await pulsar('#contenido button:has-text("Deshacer")');
  assert.deepEqual((await estado()).medidas,borrador);
  await atras();
  await menu('propuestas');
  await pagina.fill('.pr-seccion input[type=text]','Cocina con isla');
  await pagina.fill('.pr-seccion textarea','Comprobar el paso');
  await pulsar('.pr-seccion .pr-btn--acento');
  await pulsar('.pr-item .pr-btn--peligro');
  await pulsar('.pr-aviso button');
  assert.equal(await pagina.textContent('.pr-item-insignia'),'Activa');
  assert.equal(await pagina.innerText('.pr-seccion .pr-btn--acento'),'Guardar cambios');
  await atras();

  // Verificar el contrato con el exportador, incluso mientras cambia el PDF.
  await pagina.route(/\/src\/exportar\/index\.js/,r=>r.fulfill({contentType:'text/javascript',body:`
    export const exportarPDF=(_,op)=>window.pdf=op.propuesta;
    export const exportarDXF=(_,op)=>window.dxf=op.propuesta;
    export const nombreArchivo=id=>id;
    export function descargar() {}
  `}));
  async function comprobarExportacion(nombre,notas) {
    await menu('exportar');
    for (const tipo of ['PDF','DXF']) {
      await pulsar('#contenido button:has-text("'+tipo+'")');
      await pagina.waitForFunction(([k,n])=>window[k]?.nombre===n,[tipo.toLowerCase(),nombre]);
      assert.equal(await pagina.evaluate(k=>window[k].notas,tipo.toLowerCase()),notas);
    }
    await atras();
  }
  await comprobarExportacion('Cocina con isla','Comprobar el paso');
  await pagina.evaluate(async()=>{
    const {crearAlmacen}=await import('/src/propuestas/index.js');
    const a=crearAlmacen('nelson-mandela');
    location.href=a.enlace({...a.lista()[0],nombre:'Otra cocina',notas:'Enlace',medidas:[]},location.href);
  });
  await pagina.waitForSelector('#guardar-copia');
  assert.deepEqual((await estado()).medidas,[]);
  await atras(); await comprobarExportacion('Otra cocina','Enlace');
  await menu('propuestas');
  await pulsar('#contenido button:has-text("Ver mis propuestas")');
  await pulsar('#propuestas .pr-item .pr-btn--acento');
  await pagina.waitForFunction(()=>!location.hash);
  assert.deepEqual((await estado()).medidas,borrador);
  await comprobarExportacion('Cocina con isla','Comprobar el paso');
  await pagina.goto(url+'?volver'); await listo();
  assert.deepEqual((await estado()).medidas,borrador);
  await menu('medidas');
  await pulsar('#contenido button:has-text("Vaciar borrador")');
  await atras();
  await pagina.reload(); await listo();
  assert.deepEqual((await estado()).medidas,[]);
  await menu('propuestas');
  assert.equal(await pagina.textContent('.pr-item-nombre'),'Cocina con isla');
  await pagina.close();
  assert.deepEqual(errores,[]);

  const bloqueado=await browser.newPage({viewport:{width:360,height:640},isMobile:true,hasTouch:true});
  await bloqueado.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('','SecurityError');}});
    HTMLCanvasElement.prototype.getContext=()=>null;
  });
  await bloqueado.goto(url); await bloqueado.evaluate(()=>visor.listo);
  assert.equal(await bloqueado.isVisible('#reintentar'),false);
  await bloqueado.tap('#menu'); await bloqueado.tap('#abrir-propuestas');
  await bloqueado.fill('.pr-seccion input[type=text]','Cocina');
  await bloqueado.tap('.pr-seccion .pr-btn--acento');
  assert.match(await bloqueado.innerText('.pr-aviso--error'),/No se ha guardado.*archivo.*enlace/);
  assert.ok(await bloqueado.isVisible('.pr-seccion button:has-text("Compartir enlace")'));
  await bloqueado.screenshot({path:'capturas/visor-bloqueado.png'});
  const [archivo]=await Promise.all([bloqueado.waitForEvent('download'),bloqueado.tap('button:has-text("Descargar archivo")')]);
  assert.equal(JSON.parse(await readFile(await archivo.path(),'utf8')).nombre,'Cocina');
  await archivo.delete(); await bloqueado.close();
  console.log('Descarga, gestos, estancias, historial, medidas, propuestas y exportación OK');
}
