// Demo registry: the single map every consumer (lib/demo.html sandbox,
// lib/deck.js embed binding, the course hub) looks a slug up in.
// Each entry is { title, make(container, opts) }, see the demo modules for
// the make() contract (opts.stage: 'full' | 'embed', opts.controls: string[]).
import { make as makeRaster } from './raster.js';
import { make as makeRasterWalk } from './raster-walk.js';
import { make as makeMeshView } from './mesh-view.js';
import { make as makeOurScene } from './our-scene.js';
import { make as makeLod } from './lod.js';
import { make as makeMvcTransform } from './mvc-transform.js';
import { make as makeViewMatrix } from './view-matrix.js';
import { make as makeDotCross } from './dot-cross.js';
import { make as makeVectorBasics } from './vector-basics.js';
import { make as makeAxisAngle } from './axis-angle.js';
import { make as makeRotationWays } from './rotation-ways.js';
import { make as makeEulerGimbal } from './euler-gimbal.js';
import { make as makeRotCompose } from './rot-compose.js';
import { make as makeQuatSlerp } from './quat-slerp.js';
import { make as makeSpinStep } from './spin-step.js';
import { make as makeVecGeometry } from './vec-geometry.js';
import { make as makeTrsOrder } from './trs-order.js';
import { make as makeFootball } from './football.js';
import { make as makeSceneGraph } from './scene-graph.js';
import { make as makeProjection } from './projection.js';
import { make as makeMeshLab } from './mesh-lab.js';
import { make as makeLightLab } from './light-lab.js';
import { make as makeShadingLab } from './shading-lab.js';
import { make as makeRayLab } from './ray-lab.js';
import { make as makePathLab } from './path-lab.js';
import { make as makeRigLab } from './rig-lab.js';
import { make as makeParticleLab } from './particle-lab.js';
import { make as makeOptimLab } from './optim-lab.js';
import { make as makeAttentionLab } from './attention-lab.js';
import { make as makeDimsLab } from './dims-lab.js';
import { make as makeDctLab } from './dct-lab.js';
import { make as makeDiffusionPath } from './diffusion-path.js';
import { make as makeForwardPass } from './forward-pass.js';
import { make as makeTraceLab } from './trace-lab.js';
import { make as makeTexLab } from './tex-lab.js';
import { make as makeSamplingLab } from './sampling-lab.js';
import { make as makeImageLab } from './image-lab.js';
import { make as makeVolumeLab } from './volume-lab.js';
import { make as makeMeshGrid } from './mesh-grid.js';
import { make as makeUvPlacement } from './uv-placement.js';
import { make as makeIllumination } from './illumination.js';
import { make as makeBrdfLobe } from './brdf-lobe.js';
import { make as makeBumpMap } from './bump-map.js';
import { make as makeGsplat } from './gsplat.js';
import { make as makeLearnedGrid } from './learned-grid.js';
import { make as makeKeyframe } from './keyframe.js';
import { make as makeSimplifyCompare } from './simplify-compare.js';
import { make as makeDiffusion2d } from './diffusion-2d.js';
import { make as makeDiffusionDigits } from './diffusion-digits.js';
import { make as makeDiffusionImage } from './diffusion-image.js';
import { make as makeDiffusionNet } from './diffusion-net.js';
import { make as makeMlpFit } from './mlp-fit.js';
import { make as makeEmbedMap } from './embed-map.js';
import { make as makeCloth } from './cloth.js';
import { make as makeFluid } from './fluid.js';
import { make as makeFur } from './fur.js';
import { make as makeCoordNet } from './coord-net.js';
import { make as makeInverseRender } from './inverse-render.js';

export const DEMOS = {
  'raster': {
    title: 'Rasterization: One Triangle Becomes Pixels',
    make: makeRaster,
  },
  'raster-walk': {
    title: "Pineda's Algorithm, Line by Line: A Triangle Filled Pixel by Pixel",
    make: makeRasterWalk,
  },
  'mesh-view': {
    title: 'Meshes: Real Models, Wireframe to Solid',
    make: makeMeshView,
  },
  'our-scene': {
    title: 'Our Scene: A Cornell Box, Five Ways',
    make: makeOurScene,
  },
  'lod': {
    title: 'Level of Detail: One Mesh at Five Resolutions',
    make: makeLod,
  },
  'mvc-transform': {
    title: 'MVC: One Model, Two Views (Transform)',
    make: makeMvcTransform,
  },
  'view-matrix': {
    title: 'The View Matrix: Hand-Built, Glass Cockpit',
    make: makeViewMatrix,
  },
  'vector-basics': {
    title: 'Vector Basics: Points, Frames, Products, Lines, Planes, Tests, Interpolation',
    make: makeVectorBasics,
  },
  'dot-cross': {
    title: 'Dot & Cross Products: Angle and Projection',
    make: makeDotCross,
  },
  'axis-angle': {
    title: 'Axis-Angle Rotation: Rodrigues + Quaternion',
    make: makeAxisAngle,
  },
  'rotation-ways': {
    title: 'One Rotation, Five Definitions: Columns, Axis-Angle, Quaternion, Euler, From-To',
    make: makeRotationWays,
  },
  'euler-gimbal': {
    title: 'Euler Angles on Three Gimbals: Orders and Gimbal Lock',
    make: makeEulerGimbal,
  },
  'rot-compose': {
    title: 'Composing Rotations: Order Matters, and Two Turns Are One',
    make: makeRotCompose,
  },
  'quat-slerp': {
    title: 'Blending Orientations: Slerp, Nlerp, and the Long Way Round',
    make: makeQuatSlerp,
  },
  'spin-step': {
    title: 'Angular Velocity: Stepping a Spin, Linear Step vs Quaternion Step',
    make: makeSpinStep,
  },
  'vec-geometry': {
    title: 'Vector Geometry: Frames, Segments, Planes, Rays, Barycentric Weights',
    make: makeVecGeometry,
  },
  'trs-order': {
    title: 'Matrix Composition: Order Matters (T·R vs R·T)',
    make: makeTrsOrder,
  },
  'football': {
    title: 'A Spiral Pass, Step by Step: the Whole Transform Chain',
    make: makeFootball,
  },
  'scene-graph': {
    title: 'Scene Graphs: A Hand-Built Base-Arm-Hand Chain',
    make: makeSceneGraph,
  },
  'projection': {
    title: 'Perspective Projection: A Camera Frustum, Third-Person',
    make: makeProjection,
  },
  'mesh-lab': {
    title: 'Mesh Lab: Files, Winding, Topology, Normals, Building and Processing a Mesh',
    make: makeMeshLab,
  },
  'light-lab': {
    title: 'Light Lab: Light Types, the Local Equation, Exposure, sRGB',
    make: makeLightLab,
  },
  'shading-lab': {
    title: 'Shading Lab: Disk or Ball, Facets, Bump or Dent',
    make: makeShadingLab,
  },
  'ray-lab': {
    title: 'Ray Lab: Intersections, Whitted Trees, Refraction, Shadow Acne, BVH',
    make: makeRayLab,
  },
  'path-lab': {
    title: 'Path Lab: Monte Carlo, Solid Angle, a Progressive Cornell Box, One Path',
    make: makePathLab,
  },
  'rig-lab': {
    title: 'Rig Lab: Kinematics, Inverse Kinematics, Skinning, the Candy Wrapper',
    make: makeRigLab,
  },
  'particle-lab': {
    title: 'Particle Lab: One Spring, Euler and Verlet, the Fixed Step, Contacts',
    make: makeParticleLab,
  },
  'optim-lab': {
    title: 'Optimization Lab: Learning Rates, Momentum, Adam, Minibatches',
    make: makeOptimLab,
  },
  'attention-lab': {
    title: 'Attention Lab: Queries, Keys, Values, Softmax, the n² Cost',
    make: makeAttentionLab,
  },
  'forward-pass': {
    title: 'Forward Pass: a Small Network, One Step at a Time',
    make: makeForwardPass,
  },
  'trace-lab': {
    title: 'Trace Lab: A Pixel\'s Rays and Paths, Whitted Against Path Tracing',
    make: makeTraceLab,
  },
  'tex-lab': {
    title: 'Texture Lab: Lookups, Mipmaps, Anisotropy, Cube and Shadow Maps',
    make: makeTexLab,
  },
  'sampling-lab': {
    title: 'Sampling Lab: Aliasing, Zone Plates, Filters, Coverage, a Wheel on Film',
    make: makeSamplingLab,
  },
  'image-lab': {
    title: 'Image Lab: Convolution, Fourier, JPEG, Pyramids, Tone, PSNR',
    make: makeImageLab,
  },
  'dims-lab': {
    title: 'High Dimensions: the Length of Noise, Distances, the Cube\'s Surface',
    make: makeDimsLab,
  },
  'dct-lab': {
    title: 'DCT Lab: Two Bases, Rebuilding an Image, Keeping k \u00d7 k',
    make: makeDctLab,
  },
  'volume-lab': {
    title: 'Volume Lab: One Ray, Samples, Weights, a Surface, Positional Encoding',
    make: makeVolumeLab,
  },
  'mesh-grid': {
    title: 'Mesh Grids: Hand-Built Vertices, Indices, and Normals',
    make: makeMeshGrid,
  },
  'uv-placement': {
    title: 'UV Placement: A Hand-Built Texture Matrix',
    make: makeUvPlacement,
  },
  'illumination': {
    title: 'Illumination: Phong Lighting, Live N·L / R·V at a Marked Point',
    make: makeIllumination,
  },
  'brdf-lobe': {
    title: 'BRDF Lobes: Phong vs GGX-Flavored Reflectance Shape',
    make: makeBrdfLobe,
  },
  'bump-map': {
    title: 'Bump Mapping: Lighting Lies About Geometry',
    make: makeBumpMap,
  },
  'gsplat': {
    title: '3D Gaussian Splatting: A Real Scene, Live in the Browser',
    make: makeGsplat,
  },
  'learned-grid': {
    title: 'Learned Grid, Live: a Ray Traced Scene Fitted to Photos, Seen from Anywhere',
    make: makeLearnedGrid,
  },
  'gsplat-learned': {
    title: '3D Gaussian Splats of Our Scene: a Ray Traced Scene Fitted from 48 Photos',
    make: (container, opts = {}) => makeGsplat(container, { ...opts, scene: 'learned' }),
  },
  'keyframe': {
    title: 'Keyframe Animation: In-Betweening, Linear vs Smooth',
    make: makeKeyframe,
  },
  'diffusion-2d': {
    title: 'Diffusion Models: Noise a Shape, Then Learn to Undo It',
    make: makeDiffusion2d,
  },
  'mlp-fit': {
    title: 'A Neural Network Is a Function: Train One to Fit a Curve, Live',
    make: makeMlpFit,
  },
  'embed-map': {
    title: 'Embeddings: The Trained Denoiser\'s Class Vectors, Mapped',
    make: makeEmbedMap,
  },
  'diffusion-image': {
    title: 'Diffusion Models: The Forward Process on a Real Image',
    make: makeDiffusionImage,
  },
  'diffusion-digits': {
    title: 'Diffusion Models: Real Digits, Conditioning, Guidance, and the Memorization Knob',
    make: makeDiffusionDigits,
  },
  'diffusion-net': {
    title: 'Diffusion Models: A Trained Denoiser, Live in the Browser',
    make: makeDiffusionNet,
  },
  'diffusion-path': {
    title: 'Diffusion Path: the Cloud, Coarse to Fine, Commitment, 400 Dimensions',
    make: makeDiffusionPath,
  },
  'simplify-compare': {
    title: 'Mesh Simplification: QEM vs Progressive Meshes vs Gavriliu 2001',
    make: makeSimplifyCompare,
  },
  'cloth': {
    title: 'Cloth: Springs vs Constraints, and Why Stiff Springs Explode',
    make: makeCloth,
  },
  'fluid': {
    title: 'Fluids as Particles: A 2D SPH Dam Break, Live',
    make: makeFluid,
  },
  'fur': {
    title: 'Fur: 100,000 Hairs, Kajiya-Kay Lit, Live',
    make: makeFur,
  },
  'coord-net': {
    title: 'Coordinate Networks: Three MLPs Learn One Image, Live (ReLU, Fourier Features, SIREN)',
    make: makeCoordNet,
  },
  'inverse-render': {
    title: 'Inverse Rendering: Fit a Sphere\'s Albedo, Light and Shape to a Target Image',
    make: makeInverseRender,
  },
};

// Shared param-resolution idiom: both demos pick their "embed stage" slider
// ids from opts.controls, but an author can typo a control id in a slide's
// data-controls="..." attribute. Filter unknown ids against PARAMS here (one
// place) so every demo warns + drops instead of building a broken/"undefined"
// slider from a missing PARAMS[id] entry.
export function resolveControlIds(params, ids, demoLabel = 'demo') {
  const known = [];
  for (const id of ids) {
    if (Object.prototype.hasOwnProperty.call(params, id)) {
      known.push(id);
    } else {
      console.warn(`${demoLabel}: unknown control id "${id}"; skipping (no such param)`);
    }
  }
  return known;
}
