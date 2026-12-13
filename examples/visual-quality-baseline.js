/* 
 * Merry-Christ-tree visual-quality baseline (reference helper)
 * -------------------------------------------------------------
 * This is intentionally an opt-in helper, NOT wired into index.html.
 * Integrate only after checking the exact Three.js version and existing
 * renderer / composer / light setup. Avoid adding duplicate lights.
 *
 * Goals:
 * - consistent color management and restrained tone mapping;
 * - readable warm key light + cool ambient fill;
 * - soft contact shadows where device performance permits;
 * - adaptive DPR with a clarity floor (never hard-code 0.75 for every phone).
 *
 * Usage (after creating renderer, scene and camera):
 *   const visualRig = createChristmasVisualBaseline(THREE, renderer, scene, {
 *     quality: 'auto' // 'quality' | 'balanced' | 'performance' | 'auto'
 *   });
 *   function onResize() {
 *     const w = container.clientWidth, h = container.clientHeight;
 *     camera.aspect = w / h;
 *     camera.updateProjectionMatrix();
 *     renderer.setSize(w, h);
 *     visualRig.resize(w, h);
 *     // If using EffectComposer, resize it here too.
 *   }
 *   // On teardown: visualRig.dispose();
 */

(function (root) {
  'use strict';

  function chooseQuality(THREE, requested) {
    if (requested && requested !== 'auto') return requested;
    const dpr = root.devicePixelRatio || 1;
    const memory = Number(navigator.deviceMemory || 4);
    const cores = Number(navigator.hardwareConcurrency || 4);
    if (memory <= 2 || cores <= 4 || dpr <= 1) return 'performance';
    if (memory >= 8 && cores >= 8) return 'quality';
    return 'balanced';
  }

  function createChristmasVisualBaseline(THREE, renderer, scene, options) {
    options = options || {};
    const quality = chooseQuality(THREE, options.quality || 'auto');

    const presets = {
      quality:     { dprCap: 1.75, shadows: true, shadowMap: 1024, exposure: 1.05 },
      balanced:    { dprCap: 1.35, shadows: true, shadowMap: 768,  exposure: 1.0  },
      performance: { dprCap: 1.15, shadows: false, shadowMap: 512, exposure: 0.98 }
    };
    const p = presets[quality] || presets.balanced;

    // Color pipeline: guard properties for older Three.js builds.
    if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
    if ('toneMapping' in renderer && THREE.ACESFilmicToneMapping !== undefined) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = p.exposure;
    }

    // Enable soft shadows only in quality/balanced modes.
    renderer.shadowMap.enabled = p.shadows;
    if (p.shadows && THREE.PCFSoftShadowMap !== undefined) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    // Do not blindly replace the project's existing lighting.
    // This rig is a reference. Remove duplicate ambient/key lights first.
    const rig = new THREE.Group();
    rig.name = 'ChristmasVisualBaseline_LightingRig';

    const ambient = new THREE.HemisphereLight(0xb9d5ff, 0x293044, 0.72);
    ambient.name = 'cool-snow-fill';
    rig.add(ambient);

    const key = new THREE.DirectionalLight(0xffd6a0, 2.0);
    key.name = 'warm-key';
    key.position.set(-8, 14, 9);
    key.castShadow = p.shadows;
    if (key.shadow) {
      key.shadow.mapSize.set(p.shadowMap, p.shadowMap);
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 45;
      key.shadow.camera.left = -22;
      key.shadow.camera.right = 22;
      key.shadow.camera.top = 22;
      key.shadow.camera.bottom = -22;
      key.shadow.bias = -0.00015;
      key.shadow.normalBias = 0.025;
    }
    rig.add(key);

    const rim = new THREE.DirectionalLight(0x8db7ff, 0.55);
    rim.name = 'cool-rim';
    rim.position.set(10, 8, -12);
    rig.add(rim);

    scene.add(rig);

    function resize(width, height) {
      const deviceDpr = root.devicePixelRatio || 1;
      const dpr = Math.min(deviceDpr, p.dprCap);
      renderer.setPixelRatio(dpr);
      // setSize should be called by the host after this, using CSS pixel dimensions.
      if (width && height && renderer.getSize) {
        // Intentionally do not call setSize here: host owns renderer/composer sizing.
      }
    }

    resize();
    return {
      quality: quality,
      resize: resize,
      dispose: function () {
        scene.remove(rig);
        rig.traverse(function (obj) {
          if (obj.isLight && obj.shadow && obj.shadow.map) {
            obj.shadow.map.dispose();
          }
        });
      }
    };
  }

  root.createChristmasVisualBaseline = createChristmasVisualBaseline;
})(typeof window !== 'undefined' ? window : this);
