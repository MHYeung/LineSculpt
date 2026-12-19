"use client";

import React, { useCallback, useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Camera, Maximize2 } from "lucide-react";
import { BACKDROP_PRESETS, FINISH_PRESETS } from "@/lib/filamentPresets";
import type { BuiltModel } from "@/lib/geometry/meshBuilder";
import type { ColorSettings, PartKey } from "@/types/studio";

interface Viewport3DProps {
  model: BuiltModel | null;
  colors: ColorSettings;
  isBuilding: boolean;
  frameTriggerKey: string;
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
    case "nametag":
      return colors.nametagColor;
  }
}

export function Viewport3D({
  model,
  colors,
  isBuilding,
  frameTriggerKey,
}: Viewport3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    modelGroup: THREE.Group;
    gridGroup: THREE.Group;
    floorMesh: THREE.Mesh;
    pmrem: THREE.PMREMGenerator;
    envRT: THREE.WebGLRenderTarget;
  } | null>(null);

  const setCameraPreset = useCallback((preset: CameraPreset) => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const box = new THREE.Box3().setFromObject(ctx.modelGroup);
    const center = new THREE.Vector3(0, 10, 0);
    const sphere = new THREE.Sphere(center.clone(), 80);
    if (!box.isEmpty()) {
      box.getCenter(center);
      box.getBoundingSphere(sphere);
    }

    const radius = Math.max(sphere.radius, 35);
    const vFov = THREE.MathUtils.degToRad(ctx.camera.fov);
    const aspect = Math.max(0.45, ctx.camera.aspect || 1);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const limitingFov = Math.min(vFov, hFov);
    const dist = (radius / Math.sin(limitingFov / 2)) * 1.12;

    ctx.controls.target.copy(center);
    switch (preset) {
      case "iso":
        ctx.camera.position.set(
          center.x + dist * 0.56,
          center.y + dist * 0.52,
          center.z + dist * 0.65
        );
        break;
      case "front":
        ctx.camera.position.set(
          center.x,
          center.y + dist * 0.08,
          center.z + dist
        );
        break;
      case "top":
        ctx.camera.position.set(
          center.x,
          center.y + dist * 1.05,
          center.z + 0.01
        );
        break;
      case "side":
        ctx.camera.position.set(
          center.x + dist,
          center.y + dist * 0.16,
          center.z
        );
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
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;

    const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 4000);
    camera.position.set(140, 130, 175);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    // Allow tilting slightly below Y=0 to inspect underside EVA pad pockets
    controls.maxPolarAngle = Math.PI * 0.88;
    controls.minDistance = 20;
    controls.maxDistance = 900;

    // Soft studio architectural lighting
    const hemi = new THREE.HemisphereLight(0xfefdf8, 0x7c747a, 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffdf5, 1.75);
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

    const rimLight = new THREE.DirectionalLight(0xeef2e6, 0.55);
    rimLight.position.set(-160, 120, -140);
    scene.add(rimLight);

    // Shadow-receiving floor plane
    const floorGeom = new THREE.PlaneGeometry(1600, 1600);
    floorGeom.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: "#ddd8cc",
      roughness: 0.96,
      metalness: 0.0,
    });
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    floorMesh.position.y = -0.08;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const gridGroup = new THREE.Group();
    scene.add(gridGroup);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    sceneRef.current = {
      renderer,
      scene,
      camera,
      controls,
      modelGroup,
      gridGroup,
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
      while (gridGroup.children.length > 0) {
        const c = gridGroup.children[0] as THREE.LineSegments;
        gridGroup.remove(c);
        c.geometry?.dispose();
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material?.dispose();
      }
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, []);

  // Sync backdrop, build plate grid, materials, and model meshes
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const backdrop = BACKDROP_PRESETS[colors.backdrop];
    ctx.scene.background = new THREE.Color(backdrop.backgroundHex);
    (ctx.floorMesh.material as THREE.MeshStandardMaterial).color.set(
      backdrop.floorHex
    );

    // Rebuild muted 220x220mm build-plate grid in matching backdrop tones
    while (ctx.gridGroup.children.length > 0) {
      const c = ctx.gridGroup.children[0] as THREE.LineSegments;
      ctx.gridGroup.remove(c);
      c.geometry?.dispose();
      if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
      else c.material?.dispose();
    }

    if (colors.showBuildPlate) {
      const gridHelper = new THREE.GridHelper(
        220,
        22,
        new THREE.Color(backdrop.gridPrimaryHex),
        new THREE.Color(backdrop.gridSecondaryHex)
      );
      gridHelper.position.y = -0.02;
      ctx.gridGroup.add(gridHelper);

      const borderGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-110, 0, -110),
        new THREE.Vector3(110, 0, -110),
        new THREE.Vector3(110, 0, 110),
        new THREE.Vector3(-110, 0, 110),
      ]);
      const borderMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(backdrop.gridPrimaryHex),
        transparent: true,
        opacity: 0.65,
      });
      ctx.gridGroup.add(new THREE.LineLoop(borderGeom, borderMat));
    }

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

  const lastFramedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!model || model.parts.length === 0) return;
    if (lastFramedKeyRef.current !== frameTriggerKey) {
      lastFramedKeyRef.current = frameTriggerKey;
      setCameraPreset("iso");
    }
  }, [model, frameTriggerKey, setCameraPreset]);

  const handleSnapshot = () => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    ctx.renderer.render(ctx.scene, ctx.camera);
    const dataUrl = ctx.renderer.domElement.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = "overtec-polyline-render.png";
    a.click();
  };

  const isDark = BACKDROP_PRESETS[colors.backdrop].isDark;
  const hudInk = isDark ? "text-[#efece2]" : "text-[#111111]";
  const hudMuted = isDark ? "text-[#c9c3b6]" : "text-[#6e6a62]";
  const hudHover = isDark
    ? "hover:text-white"
    : "hover:text-[#111111]";

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      {/* Minimal borderless top-left metadata */}
      <div
        className={`pointer-events-none absolute top-3 left-4 flex items-center gap-2 text-[11px] ${hudMuted}`}
      >
        <span className={`font-medium tracking-tight ${hudInk}`}>
          3D Preview
        </span>
        {colors.showBuildPlate && (
          <span className="font-mono">220 × 220 mm</span>
        )}
        {isBuilding && <span className={hudInk}>· Updating</span>}
      </div>

      {/* Minimal borderless camera controls */}
      <div
        className={`absolute top-2.5 right-3 flex items-center gap-2 text-[11px] ${hudMuted}`}
      >
        {(
          [
            ["iso", "Iso"],
            ["front", "Front"],
            ["top", "Top"],
            ["side", "Side"],
          ] as Array<[CameraPreset, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setCameraPreset(key)}
            className={`cursor-pointer px-1 py-0.5 transition-colors ${hudHover}`}
          >
            {label}
          </button>
        ))}
        <span className="opacity-35">|</span>
        <button
          type="button"
          onClick={() => setCameraPreset("iso")}
          title="Fit Model"
          className={`cursor-pointer p-1 transition-colors ${hudHover}`}
        >
          <Maximize2 className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={handleSnapshot}
          title="Save Render PNG"
          className={`flex cursor-pointer items-center gap-1 px-1 py-0.5 transition-colors ${hudHover}`}
        >
          <Camera className="size-3.5" />
          <span>PNG</span>
        </button>
      </div>

      <div
        className={`pointer-events-none absolute bottom-3 left-4 text-[11px] opacity-75 ${hudMuted}`}
      >
        Drag to orbit · Scroll to zoom · Right-drag to pan
      </div>
    </div>
  );
}
