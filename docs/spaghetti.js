// Spaghetti: la página no se toca. Se dibuja encima una copia hecha con una foto
// de la pestaña, cortada en palabras e imágenes, y esa copia es la que cae.
globalThis.__spaghettiStart ??= async (photo, hintText) => {
  if (globalThis.__spaghetti) return;
  const session = { stop() { this.stopped = true; } };
  globalThis.__spaghetti = session;

  const W = innerWidth, H = innerHeight;
  const DIAG = Math.hypot(W, H);
  const UNIT = Math.min(W, H);

  // ---------- 1. La foto y las piezas ----------
  // Se decodifica a mano: así no depende de las reglas de seguridad de la página.
  const bytes = Uint8Array.from(atob(photo.slice(photo.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const SX = bitmap.width / W, SY = bitmap.height / H;
  const flat = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d', { willReadFrequently: true });
  flat.drawImage(bitmap, 0, 0);
  const pixels = flat.getImageData(0, 0, bitmap.width, bitmap.height).data;
  const colorAt = (x, y) => {
    const px = Math.min(bitmap.width - 1, Math.max(0, Math.round(x * SX)));
    const py = Math.min(bitmap.height - 1, Math.max(0, Math.round(y * SY)));
    const i = (py * bitmap.width + px) * 4;
    return [pixels[i], pixels[i + 1], pixels[i + 2]];
  };

  /** El color de fondo alrededor de un rectángulo: el que más se repite en su orilla. */
  function around(x, y, w, h) {
    const votes = new Map();
    let best = null;
    for (let k = 0; k < 6; k++) {
      const f = (k + 0.5) / 6;
      for (const [px, py] of [[x + w * f, y - 2], [x + w * f, y + h + 2], [x - 2, y + h * f], [x + w + 2, y + h * f]]) {
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const c = colorAt(px, py);
        const key = (c[0] >> 3) + ',' + (c[1] >> 3) + ',' + (c[2] >> 3);
        const vote = votes.get(key) ?? { n: 0, c };
        vote.n++;
        votes.set(key, vote);
        if (!best || vote.n > best.n) best = vote;
      }
    }
    return best?.c ?? [255, 255, 255];
  }

  const pieces = [];
  const LIMIT = 2600;
  function addPiece(r, kind) {
    const x = Math.max(0, r.left), y = Math.max(0, r.top);
    const w = Math.min(W, r.right) - x, h = Math.min(H, r.bottom) - y;
    if (w < 2 || h < 2 || pieces.length >= LIMIT) return;
    pieces.push({ x, y, w, h, kind });
  }
  const seen = (r, el) => {
    if (r.bottom <= 0 || r.right <= 0 || r.top >= H || r.left >= W) return false;
    const cx = Math.min(W - 1, Math.max(0, (r.left + r.right) / 2));
    const cy = Math.min(H - 1, Math.max(0, (r.top + r.bottom) / 2));
    const hit = document.elementFromPoint(cx, cy);
    return !hit || hit === el || el.contains(hit) || hit.contains(el);
  };
  if (document.body) {
    const range = document.createRange();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === 3) return node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        if (/^(script|style|noscript|template|head)$/i.test(node.tagName)) return NodeFilter.FILTER_REJECT;
        if (node.checkVisibility && !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
          return getComputedStyle(node).display === 'contents' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const deadline = performance.now() + 350;
    for (let node = walker.nextNode(); node && pieces.length < LIMIT; node = walker.nextNode()) {
      if (performance.now() > deadline) break;
      if (node.nodeType === 1) {
        const tag = node.tagName.toLowerCase();
        if (/^(img|video|canvas|svg|picture|iframe|input|button|select|textarea)$/.test(tag)) {
          const r = node.getBoundingClientRect();
          if (r.width < W * 0.96 || r.height < H * 0.9) if (seen(r, node)) addPiece(r, 'image');
        }
        continue;
      }
      range.selectNodeContents(node);
      const all = range.getBoundingClientRect();
      if (!all.width || !seen(all, node.parentElement)) continue;
      for (const word of node.data.matchAll(/\S+/g)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        for (const r of range.getClientRects()) {
          if (r.bottom > 0 && r.top < H) addPiece({ left: r.left - 1, right: r.right + 1, top: r.top, bottom: r.bottom }, 'word');
        }
      }
    }
  }
  // Páginas sin texto legible (un juego, un PDF): se rompen en mosaicos.
  if (pieces.length < 8) {
    pieces.length = 0;
    const n = Math.ceil(W / 56), m = Math.ceil(H / 56);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      addPiece({ left: i * W / n, right: (i + 1) * W / n, top: j * H / m, bottom: (j + 1) * H / m }, 'tile');
    }
  }
  // Lo grande abajo, las palabras encima.
  pieces.sort((a, b) => b.w * b.h - a.w * a.h);

  // El fondo de la página: la misma foto con las piezas borradas.
  const ctx = flat;
  const erase = (p) => {
    p.fill = around(p.x, p.y, p.w, p.h);
    ctx.fillStyle = `rgb(${p.fill.join()})`;
    ctx.fillRect(Math.floor(p.x * SX) - 1, Math.floor(p.y * SY) - 1, Math.ceil(p.w * SX) + 3, Math.ceil(p.h * SY) + 3);
  };
  // Primero las palabras: así las imágenes y los botones caen sin texto repetido.
  for (const p of pieces) if (p.kind === 'word') erase(p);
  const wordless = await createImageBitmap(ctx.canvas);
  for (let i = pieces.length - 1; i >= 0; i--) if (pieces[i].kind !== 'word') erase(pieces[i]);

  // ---------- 2. La capa y WebGL ----------
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;width:100vw;height:100vh;margin:0;padding:0;border:0;background:none;overflow:hidden;z-index:2147483647;max-width:none;max-height:none';
  host.popover = 'manual';
  const shadow = host.attachShadow({ mode: 'closed' });
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:none';
  const hint = document.createElement('div');
  hint.textContent = hintText;
  hint.style.cssText = 'position:absolute;left:50%;bottom:28px;transform:translateX(-50%);padding:9px 16px;border-radius:4px;background:#000c;color:#fff;font:500 15px/1.3 system-ui,sans-serif;opacity:0;transition:opacity .5s;pointer-events:none;white-space:nowrap';
  shadow.append(canvas, hint);

  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) { delete globalThis.__spaghetti; return; }

  let scale = Math.min(devicePixelRatio || 1, 2);
  const HEAD = '#version 300 es\nprecision highp float;\n';
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, HEAD + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i);
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }
  const QUAD = 'void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}';

  // Piezas de la página, ya deformadas. Al caer se calientan y brillan.
  const meshProgram = program(`
    layout(location=0) in vec2 pos; layout(location=1) in vec2 uv; layout(location=2) in vec4 fill; layout(location=3) in float moved;
    uniform vec2 size; out vec2 vUv; out vec4 vFill; out float vMoved; out vec2 vPos;
    void main(){ vUv=uv; vFill=fill; vMoved=moved; vPos=pos; gl_Position=vec4(pos.x/size.x*2.-1.,1.-pos.y/size.y*2.,0,1); }`, `
    in vec2 vUv; in vec4 vFill; in float vMoved; in vec2 vPos; out vec4 o;
    uniform sampler2D tex; uniform vec2 hole; uniform float rs;
    void main(){
      vec3 c=texture(tex,vUv).rgb;
      // Las palabras sueltan su fondo al despegarse: caen letras, no cajitas.
      float key=smoothstep(.04,.3,distance(c,vFill.rgb));
      float a=mix(1.,key,vFill.a*smoothstep(0.,.25,vMoved));
      float r=distance(vPos,hole)/max(rs,1.);
      float hot=smoothstep(6.5,1.4,r)*smoothstep(0.,.6,vMoved);
      vec3 ember=mix(vec3(1.,.32,.06),vec3(1.,.82,.5),smoothstep(3.6,1.5,r));
      c=mix(c,ember*1.25,hot*.88);
      o=vec4(c*a,a);
    }`);

  // El agujero: se siguen rayos de luz curvados (Schwarzschild) y se mira si cruzan el disco.
  const holeProgram = program(QUAD, `
    out vec4 o; uniform vec2 res; uniform float time,feed;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    vec4 disc(vec3 p,vec3 dir){
      float r=length(p.xz); if(r<2.6||r>8.2) return vec4(0);
      float a=atan(p.z,p.x);
      // Dos capas desfasadas para que el giro no enrolle el ruido hasta el infinito.
      float n=0.,s=0.;
      for(int k=0;k<2;k++){ float ph=fract(time*.12+float(k)*.5); float ang=a+(7./pow(r,1.5))*(ph*8.3);
        vec2 q=vec2(cos(ang),sin(ang))*r; float m=1.-abs(ph*2.-1.);
        n+=m*(.55*noise(q*1.5+float(k)*9.)+.3*noise(vec2(r*7.,ang*1.2)+float(k)*5.)+.15*noise(q*5.)); s+=m; }
      n/=s;
      float edge=smoothstep(2.6,3.2,r)*smoothstep(8.2,4.6,r);
      float v=1./sqrt(r); vec3 vel=normalize(vec3(-p.z,0,p.x))*v;
      float dop=pow(1./(1.+1.15*dot(vel,dir)),3.);
      float t=pow(2.9/r,1.1);
      vec3 c=mix(vec3(1.,.27,.05),vec3(1.,.72,.36),smoothstep(.3,.75,t)); c=mix(c,vec3(1.,.96,.9),smoothstep(.7,1.05,t*pow(dop,.35)));
      float d=edge*smoothstep(.12,.85,n);
      return vec4(c*dop*(.6+1.9*n)*feed,clamp(d*1.15,0.,.97));
    }
    void main(){
      vec2 q=(gl_FragCoord.xy/res*2.-1.)*13.;
      float tilt=.165; mat2 R=mat2(cos(.13),-sin(.13),sin(.13),cos(.13)); q=R*q;
      vec3 ro=vec3(0,sin(tilt),-cos(tilt))*26., f=normalize(-ro), rt=normalize(cross(vec3(0,1,0),f)), up=cross(f,rt);
      vec3 p=ro+rt*q.x+up*q.y, v=f; // rayos paralelos: el agujero se ve igual en toda la pantalla
      vec3 hv=cross(p,v); float h2=dot(hv,hv);
      vec4 acc=vec4(0); float fell=0.;
      // Salta directo a la zona donde la luz se curva.
      p+=v*13.;
      for(int i=0;i<190;i++){
        float r2=dot(p,p),r=sqrt(r2);
        if(r<1.){fell=1.;break;} if(r>16.&&dot(p,v)>0.) break;
        float dt=clamp(r*r*.022,.022,.6);
        v+=-1.5*h2*p/(r2*r2*r)*dt; vec3 np=p+v*dt;
        if(p.y*np.y<0.){ float k=p.y/(p.y-np.y); vec4 c=disc(mix(p,np,k),normalize(v)); acc.rgb+=(1.-acc.a)*c.rgb*c.a; acc.a+=(1.-acc.a)*c.a; if(acc.a>.98)break; }
        p=np;
      }
      acc.a=max(acc.a,fell); o=acc;
    }`);

  // Todo junto: página y estrellas dobladas por el lente, disco, brillo y la onda final.
  const finalProgram = program(QUAD, `
    out vec4 o; uniform sampler2D scene,holeTex; uniform vec2 size,hole; uniform float px,rs,time,box,wave,glow,flash;
    float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453);}
    vec3 sky(vec2 p){
      vec3 c=vec3(.006,.007,.016);
      for(int k=0;k<3;k++){ float s=float(k)*38.+34.; vec2 g=p/s,i=floor(g),f=fract(g); float h=hash(i+float(k)*17.);
        if(h>.7){ vec2 c0=.2+.6*vec2(hash(i+3.1),hash(i+7.7)); float d=length(f-c0)*s; float b=(h-.7)/.3;
          c+=mix(vec3(.7,.8,1.),vec3(1.,.86,.7),hash(i+1.3))*b*b*smoothstep(1.5,.1,d)*1.1; } }
      return c; }
    vec3 page(vec2 p){ vec4 s=texture(scene,vec2(p.x/size.x,1.-p.y/size.y));
      if(p.x<0.||p.y<0.||p.x>size.x||p.y>size.y) s=vec4(0); return s.rgb+(1.-s.a)*sky(p); }
    void main(){
      vec2 p=vec2(gl_FragCoord.x,size.y*px-gl_FragCoord.y)/px, d=p-hole; float r=max(length(d),.001); vec2 n=d/r;
      float open=0., rim=0.;
      if(wave>0.){ open=smoothstep(wave+3.,wave-3.,r); if(open>=1.){o=vec4(0);return;} rim=exp(-abs(r-wave)/16.); p+=n*rim*22.; d=p-hole; r=max(length(d),.001); }
      vec3 c;
      if(rs>.5){
        float e=rs*2.35; vec2 q=hole+d*(1.-e*e/(r*r)*smoothstep(size.x+size.y,0.,r)); vec2 ab=n*rs*.035*exp(-r/(rs*5.));
        c=vec3(page(q+ab).r,page(q).g,page(q-ab).b);
        c*=mix(1.,smoothstep(rs*2.,rs*6.,r),.8);
        vec2 b=d/box*.5+.5; vec4 h=vec4(0);
        if(b.x>0.&&b.y>0.&&b.x<1.&&b.y<1.) h=texture(holeTex,vec2(b.x,1.-b.y));
        c=c*(1.-h.a)+1.-exp(-h.rgb*1.35); // el disco se comprime; la página conserva sus colores
        vec2 g=d*mat2(cos(.13),sin(.13),-sin(.13),cos(.13)); g.y*=1.8; float gr=length(g)/rs;
        c+=vec3(1.,.42,.14)*glow*(.34*exp(-gr*.42)+.05*exp(-gr*.12))*smoothstep(1.6,3.2,r/rs+smoothstep(.0,1.,h.r));
      } else c=page(p);
      c+=vec3(1.,.78,.55)*rim*1.4+flash*vec3(1.,.9,.8)*exp(-r/(size.y*.22));
      o=vec4(c,1.)*(1.-open);
    }`);

  function texture(source) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, source ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (source) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  const photoTex = texture(bitmap);
  const wordlessTex = texture(wordless);
  const plateTex = texture(flat.canvas);

  const target = () => ({ tex: texture(null), fb: gl.createFramebuffer(), w: 0, h: 0 });
  const canFloat = gl.getExtension('EXT_color_buffer_float');
  function fit(t, w, h, hdr) {
    if (t.w === w && t.h === h) return;
    t.w = w; t.h = h;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    if (hdr && canFloat) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  }
  const sceneT = target(), holeT = target();

  // ---------- 3. Mallas ----------
  // Cada pieza es una rejilla. Como sus puntos caen a distinta velocidad, se estira.
  function buildMesh(list) {
    let nv = 0, ni = 0;
    for (const p of list) {
      p.nx = p.grid?.[0] ?? Math.min(18, Math.max(3, Math.ceil(p.w / (p.kind === 'word' ? 9 : 16))));
      p.ny = p.grid?.[1] ?? Math.min(18, Math.max(p.kind === 'word' ? 2 : 3, Math.ceil(p.h / 16)));
      p.v0 = nv; p.i0 = ni;
      nv += (p.nx + 1) * (p.ny + 1); ni += p.nx * p.ny * 6;
    }
    const pos = new Float32Array(nv * 2), home = new Float32Array(nv * 2), uv = new Float32Array(nv * 2);
    const fill = new Uint8Array(nv * 4), moved = new Float32Array(nv), index = new Uint32Array(ni);
    let v = 0, k = 0;
    for (const p of list) {
      for (let j = 0; j <= p.ny; j++) for (let i = 0; i <= p.nx; i++) {
        const x = p.x + p.w * i / p.nx, y = p.y + p.h * j / p.ny;
        pos[v * 2] = home[v * 2] = x; pos[v * 2 + 1] = home[v * 2 + 1] = y;
        uv[v * 2] = x / W; uv[v * 2 + 1] = y / H;
        if (p.fill) fill.set(p.fill, v * 4);
        fill[v * 4 + 3] = p.kind === 'word' ? 255 : 0;
        if (i < p.nx && j < p.ny) {
          const a = v, b = v + 1, c = v + p.nx + 1, d = c + 1;
          index.set([a, b, c, b, d, c], k); k += 6;
        }
        v++;
      }
      p.start = -1;
      p.cx = p.x + p.w / 2; p.cy = p.y + p.h / 2;
      p.luck = Math.random();
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const attr = (loc, data, size, type, usage) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, type, type === gl.UNSIGNED_BYTE, 0, 0);
      return b;
    };
    const posB = attr(0, pos, 2, gl.FLOAT, gl.DYNAMIC_DRAW);
    attr(1, uv, 2, gl.FLOAT, gl.STATIC_DRAW);
    attr(2, fill, 4, gl.UNSIGNED_BYTE, gl.STATIC_DRAW);
    const movedB = attr(3, moved, 1, gl.FLOAT, gl.DYNAMIC_DRAW);
    const indexB = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexB);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
    return { list, pos, home, moved, index, live: index.slice(), vao, posB, movedB, count: ni, still: ni };
  }
  const plate = buildMesh([{ x: 0, y: 0, w: W, h: H, kind: 'plate', grid: [96, Math.max(24, Math.round(96 * H / W))] }]);
  const boxes = buildMesh(pieces.filter((p) => p.kind !== 'word'));
  const words = buildMesh(pieces.filter((p) => p.kind === 'word'));

  // ---------- 4. El movimiento ----------
  const hole = { x: W / 2, y: H / 2, tx: W / 2, ty: H / 2, rs: 0 };
  const FULL = UNIT * 0.062;
  let time = 0, eaten = 0, plateStart = -1, emptyAt = -1, waveAt = -1;

  /** Velocidad de caída: gira y se acerca, más rápido cuanto más cerca. */
  function fall(mesh, p, dt, ramp) {
    const { pos, home, moved } = mesh;
    const end = p.v0 + (p.nx + 1) * (p.ny + 1);
    const rs = Math.max(hole.rs, 4), V = UNIT * 0.58;
    let inside = 0;
    for (let v = p.v0; v < end; v++) {
      const i = v * 2;
      let dx = pos[i] - hole.x, dy = pos[i + 1] - hole.y;
      let r = Math.hypot(dx, dy);
      if (r < rs * 0.9) { inside++; continue; }
      const age = time - p.start - ramp(home[i], home[i + 1]);
      if (age <= 0) continue;
      const go = Math.min(1, age / 1.1) ** 2;
      const s = V * Math.min(3.4, (UNIT * 0.3 / r) ** 0.75) * go;
      const inward = s * (0.42 + 0.35 * Math.min(1, rs * 3 / r)), spin = s * 1.0;
      const nr = Math.max(rs * 0.5, r - inward * dt);
      const da = spin * dt / r, c = Math.cos(da), q = Math.sin(da), k = nr / r;
      pos[i] = hole.x + (dx * c - dy * q) * k;
      pos[i + 1] = hole.y + (dx * q + dy * c) * k;
      moved[v] = Math.min(1, age);
    }
    return inside === end - p.v0;
  }

  function step(dt) {
    time += dt;
    hole.x += (hole.tx - hole.x) * Math.min(1, dt * 7);
    hole.y += (hole.ty - hole.y) * Math.min(1, dt * 7);
    const born = Math.min(1, time / 1.3);
    const meal = Math.min(1, eaten / Math.max(1, pieces.length));
    let size = FULL * (born * born * (3 - 2 * born)) * (0.62 + 0.38 * meal);
    if (waveAt >= 0) size *= Math.max(0, 1 - (time - waveAt) / 0.28);
    hole.rs += (size - hole.rs) * Math.min(1, dt * 9);

    const reach = time < 0.8 ? 0 : hole.rs * 3 + DIAG * 0.62 * ((time - 0.8) / 5.2) ** 1.3;
    for (const mesh of [boxes, words]) {
      const falling = [];
      let k = 0;
      const keep = (p) => {
        const n = p.nx * p.ny * 6;
        mesh.live.set(mesh.index.subarray(p.i0, p.i0 + n), k);
        k += n;
      };
      for (const p of mesh.list) {
        if (p.done) continue;
        if (p.start < 0) {
          const d = Math.hypot(p.cx - hole.x, p.cy - hole.y) * (0.82 + 0.36 * p.luck);
          if (d < reach) p.start = time;
          else if (reach && d < reach * 1.5 + 60) { // tiembla antes de soltarse
            const a = Math.max(0, 1 - (d - reach) / (reach * 0.5 + 60)) * 1.6;
            const ox = Math.sin(time * 43 + p.luck * 90) * a, oy = Math.cos(time * 37 + p.luck * 50) * a;
            for (let v = p.v0, e = p.v0 + (p.nx + 1) * (p.ny + 1); v < e; v++) {
              mesh.pos[v * 2] = mesh.home[v * 2] + ox; mesh.pos[v * 2 + 1] = mesh.home[v * 2 + 1] + oy;
            }
          }
        }
        if (p.start < 0) keep(p);
        else if (fall(mesh, p, dt, () => 0)) { p.done = true; eaten++; }
        else falling.push(p);
      }
      // Lo que ya vuela va encima de lo que sigue en su lugar.
      mesh.still = k;
      falling.forEach(keep);
      mesh.count = k;
    }

    // Cuando ya casi no quedan piezas, se rompe el fondo.
    const sheet = plate.list[0];
    if (plateStart < 0 && (eaten > pieces.length * 0.62 || time > 8.5)) {
      plateStart = sheet.start = time;
      sheet.ox = hole.x; sheet.oy = hole.y;
    }
    if (plateStart >= 0 && !sheet.done) {
      sheet.done = fall(plate, sheet, dt, (x, y) => Math.max(0, Math.hypot(x - sheet.ox, y - sheet.oy) - hole.rs * 2) / DIAG * 2.6)
        || time - plateStart > 7;
      // Los triángulos con todos sus puntos dentro ya no se dibujan.
      let m = 0;
      const { index, live, pos } = plate, r2 = (hole.rs * 1.02) ** 2;
      const gone = (v) => (pos[v * 2] - hole.x) ** 2 + (pos[v * 2 + 1] - hole.y) ** 2 < r2;
      for (let i = 0; i < index.length; i += 3) {
        if (gone(index[i]) && gone(index[i + 1]) && gone(index[i + 2])) continue;
        live[m++] = index[i]; live[m++] = index[i + 1]; live[m++] = index[i + 2];
      }
      plate.count = m;
    }
    if (sheet.done && emptyAt < 0 && (eaten >= pieces.length || time - plateStart > 7)) emptyAt = time;
    if (waveAt < 0 && (session.stopped || (emptyAt >= 0 && time - emptyAt > 2.2 && !dragging))) waveAt = time;
  }

  // ---------- 5. Dibujo ----------
  function drawMesh(mesh, tex, sub, from = 0, to = mesh.count) {
    if (to <= from) return;
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.pos);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.movedB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.moved);
    if (sub && mesh.count) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, mesh.live, 0, mesh.count);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.drawElements(gl.TRIANGLES, to - from, gl.UNSIGNED_INT, from * 4);
  }

  function draw() {
    const cw = Math.round(W * scale), ch = Math.round(H * scale);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    fit(sceneT, cw, ch);
    const box = Math.max(1, hole.rs * 13);
    const hs = Math.min(1100, Math.max(64, Math.ceil(box * 2 * Math.min(scale, 1.25) / 64) * 64));
    fit(holeT, hs, hs, true);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneT.fb);
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(meshProgram.p);
    gl.uniform2f(meshProgram.u.size, W, H);
    gl.uniform2f(meshProgram.u.hole, hole.x, hole.y);
    gl.uniform1f(meshProgram.u.rs, hole.rs);
    if (!plate.list[0].done) drawMesh(plate, plateTex, plateStart >= 0);
    drawMesh(boxes, wordlessTex, true, 0, boxes.still);
    drawMesh(words, photoTex, true, 0, words.still);
    drawMesh(boxes, wordlessTex, true, boxes.still);
    drawMesh(words, photoTex, true, words.still);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, holeT.fb);
    gl.viewport(0, 0, hs, hs);
    gl.useProgram(holeProgram.p);
    gl.uniform2f(holeProgram.u.res, hs, hs);
    gl.uniform1f(holeProgram.u.time, time);
    gl.uniform1f(holeProgram.u.feed, 0.55 + 0.6 * Math.min(1, eaten / Math.max(1, pieces.length * 0.5)));
    if (hole.rs > 0.5) gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    const { p, u } = finalProgram;
    gl.useProgram(p);
    gl.bindTexture(gl.TEXTURE_2D, sceneT.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, holeT.tex);
    gl.uniform1i(u.scene, 0); gl.uniform1i(u.holeTex, 1);
    gl.uniform2f(u.size, W, H); gl.uniform2f(u.hole, hole.x, hole.y);
    gl.uniform1f(u.px, scale); gl.uniform1f(u.rs, hole.rs); gl.uniform1f(u.box, box);
    const since = waveAt < 0 ? -1 : time - waveAt;
    gl.uniform1f(u.wave, since > 0.16 ? DIAG * 1.1 * ((since - 0.16) / 0.95) ** 1.7 + 1 : 0);
    gl.uniform1f(u.flash, since < 0 ? 0 : Math.max(0, Math.sin(Math.min(1, since / 0.5) * Math.PI)) * 0.9);
    gl.uniform1f(u.glow, Math.min(1, time / 2) * (0.6 + 0.4 * Math.min(1, eaten / 60)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return since > 1.15;
  }

  // ---------- 6. Vida y final ----------
  const life = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal: life.signal, capture: true, passive: false });
  let dragging = false;
  const point = (e) => { hole.tx = Math.min(W, Math.max(0, e.clientX)); hole.ty = Math.min(H, Math.max(0, e.clientY)); };
  on(canvas, 'pointerdown', (e) => { dragging = true; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; point(e); hint.style.opacity = 0; });
  on(canvas, 'pointermove', (e) => { if (dragging) point(e); });
  for (const type of ['pointerup', 'pointercancel']) on(canvas, type, () => { dragging = false; canvas.style.cursor = 'grab'; });
  on(window, 'wheel', (e) => e.preventDefault());
  on(window, 'keydown', (e) => { if (e.key === 'Escape') session.stop(); e.preventDefault(); e.stopImmediatePropagation(); });
  on(window, 'resize', () => finish());
  on(canvas, 'webglcontextlost', () => finish());

  function finish() {
    life.abort();
    host.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    delete globalThis.__spaghetti;
  }
  session.advance = (dt) => { step(dt); if (draw()) finish(); }; // para probar cuadro por cuadro

  document.documentElement.append(host);
  try { host.showPopover(); } catch { /* sin popover: queda el z-index */ }
  draw();
  setTimeout(() => { hint.style.opacity = 1; }, 700);
  setTimeout(() => { hint.style.opacity = 0; }, 4200);
  if (globalThis.__spaghettiManual) return;

  let before = performance.now(), slow = 0;
  requestAnimationFrame(function frame(now) {
    if (life.signal.aborted) return;
    const ms = now - before;
    before = now;
    // Si la compu no alcanza, baja la resolución antes que la fluidez.
    slow = ms > 24 && ms < 200 ? slow + 1 : Math.max(0, slow - 0.25);
    if (slow > 10 && scale > 0.8) { scale = Math.max(0.75, scale * 0.8); slow = 0; }
    try {
      step(Math.min(0.033, ms / 1000));
      if (draw()) return finish();
    } catch { return finish(); }
    requestAnimationFrame(frame);
  });
};
