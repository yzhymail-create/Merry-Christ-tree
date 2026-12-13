/*
 * Reindeer harness + sleigh traces (Three.js)
 * ------------------------------------------------------------
 * Purpose:
 *   Add a visible chest/belly harness to an existing +Z-forward reindeer GLB,
 *   then connect two independent leather traces to the front of a sleigh.
 *
 * Integration:
 *   const rig = addReindeerHarnessRig(THREE, deer, sleigh, scene);
 *   Call AFTER positioning/scaling/rotating both GLB roots and AFTER adding
 *   them to the scene. The helper computes world-space endpoints from their
 *   transformed bounding boxes.
 *
 * Assumptions to verify against the actual GLBs:
 *   - Both models face local +Z (the current index.html documents this).
 *   - Their visible geometry is inside their object-space bounding boxes.
 *   - Sleigh front is local +Z. If not, change sleighFrontSign below.
 *
 * This is an opt-in example. It does not replace the existing scene code
 * automatically and does not modify either source GLB.
 */
(function (global) {
  'use strict';

  function addReindeerHarnessRig(THREE, deerRoot, sleighRoot, scene, options) {
    if (!THREE || !deerRoot || !sleighRoot || !scene) {
      throw new Error('addReindeerHarnessRig requires THREE, deerRoot, sleighRoot and scene');
    }

    var opt = options || {};
    var strapColor = opt.strapColor === undefined ? 0x4a2818 : opt.strapColor;
    var metalColor = opt.metalColor === undefined ? 0xc99a43 : opt.metalColor;
    var traceColor = opt.traceColor === undefined ? 0x382015 : opt.traceColor;
    var traceSag = opt.traceSag === undefined ? 0.16 : opt.traceSag;
    var sleighFrontSign = opt.sleighFrontSign === undefined ? 1 : opt.sleighFrontSign;

    deerRoot.updateMatrixWorld(true);
    sleighRoot.updateMatrixWorld(true);

    // Measure mesh bounds in each model root's local coordinate system.
    // A world-axis-aligned Box3 would swap/overestimate width and depth after
    // the current scene rotates the models by ~180 degrees around Y.
    function getLocalBounds(root) {
      root.updateMatrixWorld(true);
      var inverseRoot = root.matrixWorld.clone().invert();
      var bounds = new THREE.Box3();
      bounds.makeEmpty();
      root.traverse(function (obj) {
        if (!obj.isMesh || !obj.geometry) return;
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        if (!obj.geometry.boundingBox) return;
        var meshToRoot = inverseRoot.clone().multiply(obj.matrixWorld);
        var meshBounds = obj.geometry.boundingBox.clone().applyMatrix4(meshToRoot);
        bounds.union(meshBounds);
      });
      if (bounds.isEmpty()) throw new Error('Model has no measurable mesh bounds');
      return bounds;
    }

    var deerBox = getLocalBounds(deerRoot);
    var deerSize = deerBox.getSize(new THREE.Vector3());
    var localCenter = deerBox.getCenter(new THREE.Vector3());
    if (deerSize.x < 0.001 || deerSize.y < 0.001 || deerSize.z < 0.001) {
      throw new Error('Reindeer bounding box is empty; check the GLB before adding the harness');
    }

    // The current asset pipeline states that models face +Z. All dimensions
    // below are now true local-space dimensions, independent of world rotation.
    var sx = deerSize.x;
    var sy = deerSize.y;
    var sz = deerSize.z;

    var harness = new THREE.Group();
    harness.name = 'proceduralReindeerHarness';
    deerRoot.add(harness);

    var leather = new THREE.MeshStandardMaterial({
      color: strapColor, roughness: 0.78, metalness: 0.02
    });
    var brass = new THREE.MeshStandardMaterial({
      color: metalColor, roughness: 0.34, metalness: 0.72
    });

    var bodyY = localCenter.y - sy * 0.02;
    var chestZ = localCenter.z + sz * 0.16;
    var rearZ = localCenter.z - sz * 0.23;
    var halfW = sx * 0.34;
    var ringY = bodyY - sy * 0.02;
    var ringDepth = sz * 0.25;
    var tubeRadius = Math.max(0.018, Math.min(sx, sy, sz) * 0.018);

    function addTube(parent, points, radius, material, closed) {
      var curve = new THREE.CatmullRomCurve3(points, !!closed, 'centripetal');
      var mesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, Math.max(24, points.length * 8), radius, 8, !!closed),
        material
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    // Chest collar: a closed loop around the shoulder/chest region.
    var chestLoop = [];
    for (var i = 0; i < 40; i++) {
      var a = (i / 40) * Math.PI * 2;
      chestLoop.push(new THREE.Vector3(
        Math.cos(a) * halfW,
        ringY + Math.sin(a) * sy * 0.105,
        chestZ + Math.sin(a) * ringDepth
      ));
    }
    addTube(harness, chestLoop, tubeRadius * 1.45, leather, true);

    // Belly girth: a second closed loop, visibly separated from the chest collar.
    var bellyLoop = [];
    for (var j = 0; j < 40; j++) {
      var b = (j / 40) * Math.PI * 2;
      bellyLoop.push(new THREE.Vector3(
        Math.cos(b) * halfW * 0.92,
        ringY - sy * 0.12 + Math.sin(b) * sy * 0.085,
        rearZ + Math.sin(b) * ringDepth * 0.88
      ));
    }
    addTube(harness, bellyLoop, tubeRadius * 1.25, leather, true);

    // Two back straps connect the chest collar to the rear girth.
    [-1, 1].forEach(function (side) {
      addTube(harness, [
        new THREE.Vector3(side * halfW * 0.82, ringY + sy * 0.08, chestZ),
        new THREE.Vector3(side * halfW * 0.78, ringY + sy * 0.12, localCenter.z),
        new THREE.Vector3(side * halfW * 0.82, ringY + sy * 0.04, rearZ)
      ], tubeRadius * 1.1, leather, false);
    });

    // Small brass rings at the two rear pull points make the load path legible.
    var pullLocal = [];
    [-1, 1].forEach(function (side) {
      var p = new THREE.Vector3(side * halfW * 0.88, ringY, rearZ - sz * 0.015);
      pullLocal.push(p);
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(tubeRadius * 2.5, tubeRadius * 0.48, 8, 18),
        brass
      );
      ring.position.copy(p);
      ring.rotation.y = Math.PI / 2;
      harness.add(ring);
    });

    // Sleigh-side attachment points are derived from its local bounding box.
    var sleighBox = getLocalBounds(sleighRoot);
    var sleighSize = sleighBox.getSize(new THREE.Vector3());
    var sleighLocalCenter = sleighBox.getCenter(new THREE.Vector3());
    var sleighPullLocal = [
      new THREE.Vector3(-sleighSize.x * 0.28, sleighLocalCenter.y + sleighSize.y * 0.16,
        sleighLocalCenter.z + sleighFrontSign * sleighSize.z * 0.43),
      new THREE.Vector3(sleighSize.x * 0.28, sleighLocalCenter.y + sleighSize.y * 0.16,
        sleighLocalCenter.z + sleighFrontSign * sleighSize.z * 0.43)
    ];

    var traceMaterial = new THREE.MeshStandardMaterial({
      color: traceColor, roughness: 0.82, metalness: 0.01
    });
    var traceGroup = new THREE.Group();
    traceGroup.name = 'sleighLeatherTraces';
    scene.add(traceGroup);

    var traceMeshes = [];
    for (var k = 0; k < 2; k++) {
      var from = deerRoot.localToWorld(pullLocal[k].clone());
      var to = sleighRoot.localToWorld(sleighPullLocal[k].clone());
      var mid = from.clone().lerp(to, 0.5);
      mid.y -= traceSag;
      var traceCurve = new THREE.QuadraticBezierCurve3(from, mid, to);
      var trace = new THREE.Mesh(
        new THREE.TubeGeometry(traceCurve, 32, tubeRadius * 0.72, 7, false),
        traceMaterial
      );
      trace.castShadow = true;
      trace.receiveShadow = true;
      traceGroup.add(trace);
      traceMeshes.push(trace);
    }

    return {
      harness: harness,
      traces: traceGroup,
      traceMeshes: traceMeshes,
      dispose: function () {
        harness.parent && harness.parent.remove(harness);
        traceGroup.parent && traceGroup.parent.remove(traceGroup);
        harness.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
        });
        traceGroup.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
        });
        leather.dispose();
        brass.dispose();
        traceMaterial.dispose();
      }
    };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = addReindeerHarnessRig;
  } else {
    global.addReindeerHarnessRig = addReindeerHarnessRig;
  }
})(typeof window !== 'undefined' ? window : this);
