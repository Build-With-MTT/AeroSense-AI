import * as T from "./lib/three.module.min.js";
const motion = matchMedia("(prefers-reduced-motion: reduce)");
function view(canvas, z) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.z = z;
  const resize = () => {
    let w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w * h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  const sun = new T.DirectionalLight(0xfffaff, 2.75);
  sun.position.set(-4, 5, 3);
  scene.add(sun, new T.HemisphereLight(0xe7faff, 0x86aaca, 1.45));
  return { scene, camera, renderer, observer };
}
export function earth(canvas) {
  const { scene, camera, renderer, observer } = view(canvas, 3.48);
  const planet = new T.Group();
  scene.add(planet);
  const textures = new T.TextureLoader();
  function layer(r, material) {
    const mesh = new T.Mesh(new T.SphereGeometry(r, 96, 64), material);
    planet.add(mesh);
    return mesh;
  }
  const color = textures.load("/web/lib/earth.jpg");
  color.colorSpace = T.SRGBColorSpace;
  const clouds = textures.load("/web/lib/cloud.png");
  layer(
    1,
    new T.MeshPhongMaterial({ map: color, shininess: 6, specular: 0x132943 }),
  );
  const sky = layer(
    1.007,
    new T.MeshPhongMaterial({
      map: clouds,
      transparent: true,
      opacity: 0.73,
      depthWrite: false,
    }),
  );
  layer(
    1.012,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader:
        "varying float f;void main(){vec4 p=modelViewMatrix*vec4(position,1.); f=pow(1.-max(0.,dot(normalize(normalMatrix*normal),normalize(-p.xyz))),3.);gl_Position=projectionMatrix*p;}",
      fragmentShader:
        "varying float f;void main(){gl_FragColor=vec4(.17,.76,1.,f);}",
    }),
  );
  const dots = new T.BufferGeometry(),
    positions = [];
  for (let i = 0; i < 900; i++)
    positions.push(
      (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 10,
      -Math.random() * 10,
    );
  dots.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  scene.add(
    new T.Points(dots, new T.PointsMaterial({ size: 0.013, color: 0xb9ffff })),
  );
  let yaw = -2.8,
    pitch = 0.44,
    down,
    dx = 0,
    dy = 0,
    last = 0,
    auto = !motion.matches,
    visible = true;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(canvas);
  const toggle = document.querySelector("#auto");
  function label() {
    toggle.textContent = auto ? "Ⅱ  Pause" : "▶  Rotate";
  }
  label();
  toggle.onclick = () => {
    auto = !auto;
    label();
  };
  document.querySelector("#reset").onclick = () => {
    yaw = -2.8;
    pitch = 0.44;
    camera.position.z = 3.48;
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    down = e;
  };
  canvas.onpointerup = canvas.onpointercancel = () => (down = null);
  canvas.onpointermove = (e) => {
    if (down) {
      yaw += (e.clientX - down.clientX) * 0.009;
      pitch = T.MathUtils.clamp(
        pitch + (e.clientY - down.clientY) * 0.009,
        -1.5,
        1.5,
      );
      down = e;
    } else if (!motion.matches) {
      dx = e.offsetX / canvas.clientWidth - 0.5;
      dy = e.offsetY / canvas.clientHeight - 0.5;
    }
  };
  canvas.onpointerleave = () => (dx = dy = 0);
  canvas.onwheel = (e) => {
    e.preventDefault();
    camera.position.z = T.MathUtils.clamp(
      camera.position.z + e.deltaY * 0.002,
      2.1,
      4.6,
    );
  };
  canvas.onkeydown = (e) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      yaw += { ArrowLeft: -0.15, ArrowRight: 0.15 }[e.key] || 0;
      pitch += { ArrowUp: -0.15, ArrowDown: 0.15 }[e.key] || 0;
    }
  };
  renderer.setAnimationLoop((t) => {
    if (!visible || (t - last < 32 && !down)) return;
    const step = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (auto && !down) {
      yaw += step * 0.045;
      sky.rotation.y += step * 0.014;
    }
    planet.rotation.set(pitch + dy * 0.09, yaw + dx * 0.09, 0, "XYZ");
    camera.position.x = dx * 0.08;
    renderer.render(scene, camera);
  });
  return () => {
    renderer.setAnimationLoop(null);
    observer.disconnect();
    io.disconnect();
    scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    color.dispose();
    clouds.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
export function robot(canvas) {
  const { scene, camera, renderer } = view(canvas, 3.55);
  let body = new T.Group(),
    head = new T.Group();
  scene.add(body);
  body.add(head);
  const white = 0xe2f4fc,
    teal = 0x07bda7,
    navy = 0x092536;
  function ball(parent, c, x, y, z, w, h, d, glow = false) {
    const m = new T.Mesh(
      new T.SphereGeometry(1, 40, 24),
      glow
        ? new T.MeshBasicMaterial({ color: c })
        : new T.MeshStandardMaterial({
            color: c,
            roughness: 0.23,
            metalness: 0.22,
          }),
    );
    parent.add(m);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  head.position.y = 0.29;
  ball(head, white, 0, 0, 0, 0.8, 0.63, 0.63);
  ball(head, navy, 0, 0, 0.29, 0.711, 0.51, 0.43);
  const eyes = [];
  for (let i of [-1, 1]) {
    eyes.push(
      ball(head, 0x68ffec, i * 0.23, 0.02, 0.69, 0.07, 0.136, 0.046, true),
    );
    ball(head, teal, i * 0.76, 0, 0, 0.13, 0.24, 0.24);
  }
  ball(head, 0x60ed80, 0.14, 0.7, 0, 0.23, 0.095, 0.08).rotation.z = 0.52;
  ball(head, teal, -0.12, 0.67, 0, 0.18, 0.08, 0.08).rotation.z = -0.35;
  ball(body, white, 0, -0.5, 0, 0.46, 0.465, 0.41);
  ball(body, teal, 0, -0.54, 0.39, 0.144, 0.14, 0.06);
  ball(body, teal, -0.54, -0.5, 0, 0.13, 0.28, 0.2).rotation.z = -0.45;
  const arm = new T.Group();
  arm.position.set(0.5, -0.41, 0.07);
  body.add(arm);
  ball(arm, white, 0.19, 0, 0, 0.28, 0.14, 0.17);
  ball(arm, teal, 0.36, 0, 0.02, 0.11, 0.138, 0.17);
  let target = 0,
    last = 0;
  addEventListener(
    "pointermove",
    (e) => (target = (e.clientX / innerWidth - 0.7) * 0.65),
  );
  renderer.setAnimationLoop((t) => {
    if (t - last < 65) return;
    last = t;
    t = motion.matches ? 0 : t * 0.001;
    head.rotation.y += (target - head.rotation.y) * 0.14;
    body.position.y = Math.sin(t * 2.2) * 0.064 - 0.055;
    arm.rotation.z = document.querySelector("aside").hidden
      ? -0.55 + 0.15 * Math.cos(t)
      : 0.7 + 0.55 * Math.sin(6 * t);
    eyes.forEach((e) => (e.scale.y = t % 4 > 3.85 ? 0.025 : 0.136));
    renderer.render(scene, camera);
  });
}
