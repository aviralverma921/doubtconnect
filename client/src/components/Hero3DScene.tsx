import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

const Hero3DScene: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer | null = null;
    let animationId = 0;

    try {
      const width = container.clientWidth || 420;
      const height = container.clientHeight || 360;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 0.2, 6.2);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const group = new THREE.Group();
      scene.add(group);

      // Core knowledge polyhedron (DoubtConnect indigo-600)
      const coreGeo = new THREE.IcosahedronGeometry(1.35, 1);
      const coreWire = new THREE.WireframeGeometry(coreGeo);
      const coreLine = new THREE.LineSegments(
        coreWire,
        new THREE.LineBasicMaterial({ color: 0x4f46e5, transparent: true, opacity: 0.72 })
      );
      group.add(coreLine);

      // Inner translucent crystal
      const innerMat = new THREE.MeshStandardMaterial({
        color: 0x6366f1,
        roughness: 0.25,
        metalness: 0.15,
        transparent: true,
        opacity: 0.22,
      });
      const innerMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.88, 0), innerMat);
      group.add(innerMesh);

      // Subtle orbital ring (violet-600)
      const ringGeo = new THREE.TorusGeometry(2.05, 0.018, 12, 72);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x7c3aed, transparent: true, opacity: 0.5 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2.6;
      ring.rotation.y = 0.35;
      group.add(ring);

      const ring2Geo = new THREE.TorusGeometry(2.35, 0.012, 10, 72);
      const ring2Mat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.35 });
      const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
      ring2.rotation.x = -Math.PI / 3;
      ring2.rotation.z = 0.5;
      group.add(ring2);

      // Orbiting knowledge nodes
      const nodeGeo = new THREE.SphereGeometry(0.085, 16, 16);
      const nodeMatA = new THREE.MeshBasicMaterial({ color: 0x4f46e5 });
      const nodeMatB = new THREE.MeshBasicMaterial({ color: 0x7c3aed });
      const nodes: { mesh: THREE.Mesh; radius: number; speed: number; offset: number; tilt: number }[] = [];

      for (let i = 0; i < 6; i++) {
        const mesh = new THREE.Mesh(nodeGeo, i % 2 === 0 ? nodeMatA : nodeMatB);
        group.add(mesh);
        nodes.push({
          mesh,
          radius: i % 2 === 0 ? 2.05 : 2.35,
          speed: 0.45 + i * 0.08,
          offset: (i * Math.PI) / 3,
          tilt: i % 2 === 0 ? 0.4 : -0.55,
        });
      }

      const ambient = new THREE.AmbientLight(0xffffff, 0.9);
      const dirLight = new THREE.DirectionalLight(0x818cf8, 1.4);
      dirLight.position.set(4, 5, 6);
      scene.add(ambient, dirLight);

      let targetX = 0;
      let targetY = 0;
      const onPointerMove = (e: PointerEvent) => {
        const rect = container.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        targetX = nx * 0.32;
        targetY = -ny * 0.25;
      };
      container.addEventListener('pointermove', onPointerMove);

      const handleResize = () => {
        if (!renderer || !container) return;
        const w = container.clientWidth || 420;
        const h = container.clientHeight || 360;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      const clock = new THREE.Clock();
      const renderFrame = () => {
        const t = clock.getElapsedTime();
        if (!prefersReducedMotion) {
          coreLine.rotation.y = t * 0.18;
          coreLine.rotation.x = t * 0.09;
          innerMesh.rotation.y = -t * 0.24;
          ring.rotation.z = t * 0.12;
          ring2.rotation.z = -t * 0.09;
          nodes.forEach((n) => {
            const angle = t * n.speed + n.offset;
            n.mesh.position.set(
              Math.cos(angle) * n.radius,
              Math.sin(angle * 0.8) * 0.65 * n.tilt,
              Math.sin(angle) * n.radius
            );
          });
          group.rotation.y += (targetX - group.rotation.y) * 0.06;
          group.rotation.x += (targetY - group.rotation.x) * 0.06;
        } else {
          nodes.forEach((n) => {
            const angle = n.offset;
            n.mesh.position.set(
              Math.cos(angle) * n.radius,
              Math.sin(angle * 0.8) * 0.65 * n.tilt,
              Math.sin(angle) * n.radius
            );
          });
        }
        renderer?.render(scene, camera);
        if (!prefersReducedMotion) {
          animationId = requestAnimationFrame(renderFrame);
        }
      };

      renderFrame();

      return () => {
        cancelAnimationFrame(animationId);
        container.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('resize', handleResize);
        coreGeo.dispose();
        coreWire.dispose();
        innerMat.dispose();
        ringGeo.dispose();
        ringMat.dispose();
        ring2Geo.dispose();
        ring2Mat.dispose();
        nodeGeo.dispose();
        nodeMatA.dispose();
        nodeMatB.dispose();
        renderer?.dispose();
      };
    } catch {
      setWebglFailed(true);
      return undefined;
    }
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full h-[320px] sm:h-[380px] rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col items-center justify-center p-6 text-center shadow-sm">
        <div className="w-20 h-20 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-2xl mb-3">
          DC
        </div>
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Connected Academic Graph</p>
        <p className="text-xs text-slate-500 mt-1 max-w-xs">Peer doubts, AI tutoring, quizzes, and campus intelligence working in sync.</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[320px] sm:h-[380px] rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm shadow-sm overflow-hidden">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" aria-label="Interactive 3D DoubtConnect knowledge network" />
      <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span className="px-2.5 py-1 rounded-full bg-white/90 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 font-medium">
          Move pointer to explore
        </span>
        <span className="px-2.5 py-1 rounded-full bg-indigo-50/90 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70 font-medium">
          DoubtConnect 3D Graph
        </span>
      </div>
    </div>
  );
};

export default Hero3DScene;
