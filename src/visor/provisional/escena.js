// Sustituto de desarrollo hasta que esté disponible src/escena.
import * as T from 'three';
export function crearEscena(piso, { alProgresar }) {
  const raiz = new T.Group(), muebles = new T.Group(), techos = new T.Group(), medibles = [];
  const { datos } = piso;
  const sol = new T.DirectionalLight(0xffefd7, 2);
  sol.position.set(3,6,-5);
  raiz.add(muebles,techos,sol,new T.HemisphereLight(0xfffaff,0xddcbb5,1.9));
  function pieza(g, geo, color, id) {
    const m = new T.Mesh(geo,new T.MeshStandardMaterial({color,side:T.DoubleSide}));
    m.name = id;
    g.add(m); medibles.push(m);
    return m;
  }
  function caja({caja:[a,b,c,d],z:[e,f],id,muro},color,g=raiz) {
    const m = pieza(g,new T.BoxGeometry(c-a,f-e,d-b),color,id??muro);
    m.position.set((a+c)/2,(e+f)/2,(b+d)/2);
  }
  for (const s of piso.solidos) caja(s,datos.acabados.blanco.color);
  for (const e of datos.espacios) {
    const geo = new T.ShapeGeometry(new T.Shape(e.poligono.map(p=>new T.Vector2(...p)))).rotateX(Math.PI/2);
    pieza(raiz,geo,datos.acabados[e.suelo].color,e.id);
    if (e.techo.z) pieza(techos,geo,0xffffff,e.id).position.y = e.techo.z;
  }
  for (const q of datos.equipamiento) if (q.tipo !== 'huecoAparato') caja(q,datos.acabados[q.acabado]?.color??0xeeeeee);
  for (const f of datos.muebles) caja(f,f.tipo==='alfombra'?0xd7c8b7:0x9b8c7c,muebles);
  alProgresar(1);
  return { raiz, medibles, ponerMuebles(v){ muebles.visible=v; }, verTechos(v){ techos.visible=v; },
    modo(){}, actualizar(){},
    paraExportar({muebles:incluir}) {
      const grupo=new T.Group();
      for (const pieza of raiz.children) {
        if (pieza.isLight || (pieza===muebles && !incluir)) continue;
        const copia=pieza.clone();
        copia.visible=true; grupo.add(copia);
      }
      return grupo;
    },
    destruir(){} };
}
