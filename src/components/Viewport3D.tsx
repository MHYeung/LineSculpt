"use client";

import React, { useCallback, useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Camera, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BACKDROP_PRESETS, FINISH_PRESETS } from "@/lib/filamentPresets";
import type { BuiltModel } from "@/lib/geometry/meshBuilder";
import type { ColorSettings, PartKey } from "@/types/studio";

interface Viewport3DProps {
  model: BuiltModel | null;
  colors: ColorSettings;
  isBuilding: boolean;
}

type CameraPreset = "iso" | "front" | "top" | "side";

function getPartColor(key: PartKey, colors: ColorSettings): string {
  switch (key) {
    case "artwork":
      return colors.artworkColor;
    case "frame":
      return colors.frameColor;
    case "base":
      return colors.baseColor;
    case "connector":
      return colors.connectorColor;
  }
}

export function Viewport3D({ model, colors, isBuilding }: Viewport3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    modelGroup: THREE.Group;
    gridHelper: THREE.GridHelper;
    plateBorder: THREE.LineLoop;
    floorMesh: THREE.Mesh;
    pmrem: THREE.PMREMGenerator;
    envRT: THREE.WebGLRenderTarget;
  } | null>(null);

  const setCameraPreset = useCallback((preset: CameraPreset) => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const box = new THREE.Box3().setFromObject(ctx.modelGroup);
    const center = new THREE.Vector3(0, 10, 0);
    const size = new THREE.Vector3(120, 40, 120);
    if (!box.isEmpty()) {
      box.getCenter(center);
      box.getSize(size);
    }

    const maxDim = Math.max(size.x, size.y, size.z, 60);
    const dist = maxDim * 1.65;

    ctx.controls.target.copy(center);
    switch (preset) {
      case "iso":
        ctx.camera.position.set(
          center.x + dist * 0.65,
          center.y + dist * 0.58,
          center.z + dist * 0.78
        );
        break;
      case "front":
        ctx.camera.position.set(center.x, center.y + dist * 0.12, center.z + dist);
        break;
      case "top":
        ctx.camera.position.set(center.x, center.y + dist * 1.15, center.z + 0.01);
        break;
      case "side":
        ctx.camera.position.set(center.x + dist, center.y + dist * 0.25, center.z);
        break;
    }
    ctx.controls.update();
  }, []);

  // Initialize Three.js WebGL context once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.65;

    const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 4000);
    camera.position.set(140, 130, 175);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 20;
    controls.maxDistance = 900;

    // Studio lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 0.5);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.9);
    keyLight.position.set(140, 220, 150);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 20;
    keyLight.shadow.camera.far = 700;
    const d = 180;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    rimLight.position.set(-160, 120, -140);
    scene.add(rimLight);

    // Shadow floor plane
    const floorGeom = new THREE.PlaneGeometry(1600, 1600);
    floorGeom.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: "#161a23",
      roughness: 0.92,
      metalness: 0.0,
    });
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    floorMesh.position.y = -0.08;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // 220x220mm standard build-plate reference grid
    const gridHelper = new THREE.GridHelper(220, 22, 0x3b82f6, 0x273042);
    gridHelper.position.y = -0.02;
    scene.add(gridHelper);

    const borderGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-110, 0, -110),
      new THREE.Vector3(110, 0, -110),
      new THREE.Vector3(110, 0, 110),
      new THREE.Vector3(-110, 0, 110),
    ]);
    const borderMat = new THREE.LineBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.5,
    });
    const plateBorder = new THREE.LineLoop(borderGeom, borderMat);
    scene.add(plateBorder);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    sceneRef.current = {
      renderer,
      scene,
      camera,
      controls,
      modelGroup,
      gridHelper,
      plateBorder,
      floorMesh,
      pmrem,
      envRT,
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(100, rect.width);
      const h = Math.max(100, rect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      controls.dispose();
      floorGeom.dispose();
      floorMat.dispose();
      borderGeom.dispose();
      borderMat.dispose();
      gridHelper.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, []);

  // Sync backdrop, build plate, materials, and model meshes
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const backdrop = BACKDROP_PRESETS[colors.backdrop];
    ctx.scene.background = new THREE.Color(backdrop.backgroundHex);
    (ctx.floorMesh.material as THREE.MeshStandardMaterial).color.set(
      backdrop.floorHex
    );

    ctx.gridHelper.visible = colors.showBuildPlate;
    ctx.plateBorder.visible = colors.showBuildPlate;

    // Clear previous meshes & dispose materials (geometries are owned by model prop)
    while (ctx.modelGroup.children.length > 0) {
      const child = ctx.modelGroup.children[0] as THREE.Mesh;
      ctx.modelGroup.remove(child);
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material?.dispose();
      }
    }

    if (!model) return;

    const finish = FINISH_PRESETS[colors.finish];
    for (const part of model.parts) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: getPartColor(part.key, colors),
        roughness: finish.roughness,
        metalness: finish.metalness,
        clearcoat: finish.clearcoat,
        clearcoatRoughness: finish.clearcoatRoughness,
        transparent: finish.transparent,
        opacity: finish.opacity,
      });
      const mesh = new THREE.Mesh(part.geometry, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = part.key;
      ctx.modelGroup.add(mesh);
    }
  }, [model, colors]);

  // Reframe camera gently when switching base modes or first load
  const prevPartCountRef = useRef(0);
  useEffect(() => {
    if (!model) return;
    if (prevPartCountRef.current === 0) {
      setCameraPreset("iso");
    }
    prevPartCountRef.current = model.parts.length;
  }, [model, setCameraPreset]);

  const handleSnapshot = () => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    ctx.renderer.render(ctx.scene, ctx.camera);
    const dataUrl = ctx.renderer.domElement.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = "polyline-3d-render.png";
    a.click();
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-left HUD */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
        <div className="rounded-md border border-white/10 bg-black/60 px-2.5 py-1 text-xs text-zinc-200 backdrop-blur">
          3D Filament Preview {colors.showBuildPlate ? "• 220×220 mm Bed" : ""}
        </div>
        {isBuilding && (
          <div className="rounded-md border border-sky-500/30 bg-sky-500/15 px-2 py-1 text-xs text-sky-200 backdrop-blur">
            Extruding...
          </div>
        )}
      </div>

      {/* Top-right camera presets + snapshot */}
      <div className="absolute top-3 right-3 flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-black/60 p-1 backdrop-blur">
        {(
          [
            ["iso", "Iso"],
            ["front", "Front"],
            ["top", "Top"],
            ["side", "Side"],
          ] as Array<[CameraPreset, string]>
        ).map(([key, label]) => (
          <Button
            key={key}
            variant="ghost"
            size="xs"
            className="text-zinc-200 hover:text-white"
            onClick={() => setCameraPreset(key)}
          >
            {label}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="icon-xs"
          className="text-zinc-200 hover:text-white"
          onClick={() => setCameraPreset("iso")}
          title="Fit Model"
        >
          <Maximize2 className="size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="xs"
          className="text-zinc-200 hover:text-white"
          onClick={handleSnapshot}
          title="Save Render PNG"
        >
          <Camera className="size-3.5" />
          PNG
        </Button>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-black/45 px-2 py-1 text-[11px] text-zinc-400 backdrop-blur">
        Drag to orbit • Scroll to zoom • Right-drag to pan
      </div>
    </div>
  );
}
