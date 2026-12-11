import * as THREE from 'three';
import { AIRFIELD } from './airfield.js';
import { AIRPORTS, ALPINE_FIELD, footprint, localCoordinates, inProtectedArea } from './airports.js';
import { groundHeight, surfaceHeight, heightGrid, fbm, noise, hash, valleyCurve, westValleyCurve, calmeCurve, riverBankShader, riverX, riverHalf, nearRiver } from './terrain.js';
import { WORLD, CORE, SHAPES, REGIONS, ROUTES, LANDMARKS, VILLAGES, AIRPORT_SITES, WATER_LEVEL, regionAt, inWorld } from './regions.js';
import { inCity, cityShader } from './city.js';
import { buildCity } from './city-scenery.js';
import { buildHouses, kitMaterials } from './house-kit.js';
import { villageSquares, onSquare } from './villages.js';
import { shoreHamlets, onShoreHamlet } from './shore-hamlets.js';
import { setLit, LIT } from './lighting.js';
import { buildingLights, streetLights, litPlaces, createNightLights, createMovingLights, VEHICLE_LIGHTS } from './night-lights.js';
import { aurinPlan, inAurin } from './aurin.js';
import { buildAurin } from './aurin-scenery.js';
import { vauclairPlan, inVauclair } from './vauclair.js';
import { buildVauclair } from './vauclair-scenery.js';
import { portSereinPlan, inPortSerein } from './port-serein.js';
import { buildPortSerein } from './port-serein-scenery.js';
import { airportTownPlan, inAirportTown } from './airport-town.js';
import { buildAirportTown } from './airport-town-scenery.js';
import { verdancePlan, inVerdance } from './verdance.js';
import { buildVerdance } from './verdance-scenery.js';
import { bellarivePlan, inBellarive } from './bellarive.js';
import { buildBellarive } from './bellarive-scenery.js';
import { saintAubryPlan, inSaintAubry } from './saint-aubry.js';
import { buildSaintAubry } from './saint-aubry-scenery.js';
import { townPlans, inTowns } from './towns.js';
import { buildTown } from './town-scenery.js';
import { buildVillageCharacter } from './village-scenery.js';
// The house kit's materials, shared by the villages, their streets, the hamlets and the farms.
let houseKit = null;
const houseMaterials = () => (houseKit ??= kitMaterials());
import { Sky } from 'three/addons/objects/Sky.js';
import { createSunFlare } from './sun-flare.js';
import { createWaterReflection } from './water-reflection.js';
import { synthesiseSurfaces, surfaceTextures, surfaceShader, SURFACE_TILE, MOUNTAIN } from './terrain-surfaces.js';
import { createRainShafts } from './rain-shafts.js';
import { makeWettable, setWet, WETNESS } from './wet-surfaces.js';
import { createGlowMaterial, runwayGlow, GLOW_INTENSITY } from './runway-glow.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { windsockYaw, windsockDroop, WINDSOCK } from './wind.js';
import { nearChurch, onLandmark, RAIL_ROUTES } from './landmarks.js';
import { buildLandmarks } from './landmark-scenery.js';
import { buildNavaids } from './navaid-scenery.js';
import { litAtNight, setAirportNight } from './airport-night.js';
import { pilotLights, updatePilotLighting } from './pilot-lighting.js';
import { buildSeaStacks } from './sea-stacks.js';
import { buildGlacierLakes } from './glacier-lakes.js';
import { buildHub } from './hub-airport.js';
import { dressField } from './airfield-dressing.js';
import { useImpostorRenderer, PARKED_DETAIL } from './parked-aircraft.js';
import { rangedInstances, streetFurniture } from './instance-range.js';
import { FIELD, farmlandShader, inField, farmable, hedgerowSpots, farmsteadSites, fieldAt, orchardSpots } from './farmland.js';
import { FLEET, planBoats, boatPose } from './boats.js';
import { canopyShader, canopyAt, standAt, edgeDetail } from './canopy.js';
import { borealMaskShader, graniteShader, borealAt, graniteAt, borealBirch, BOREAL } from './boreal.js';
import { glacierShader, glacierAt } from './glaciers.js';
import { cirqueShader } from './cirques.js';
import { meadowShader, meadowBloom } from './meadows.js';
import { buildRiver, buildJetties, drawnHeight } from './rivers.js';
import { buildValleyRivers } from './valley-rivers.js';
import { buildWaterfalls } from './waterfalls.js';
import { buildSkiResort, onPiste } from './ski.js';
import { buildAlpineLife } from './alpine-life.js';
import { buildSteamers } from './steamers.js';
import { carGeometry, vanGeometry, busGeometry, lorryGeometry, tractorGeometry, TRACTORS, tractorCell, tractorPose } from './vehicles.js';
import { vineyardShader, vineyardAt, mayBeVineyard } from './vineyards.js';
import { makeRun, runVehicles, vehiclePose } from './traffic.js';
import { WIND, windFarms, rotorAngle } from './windfarms.js';
import { BIRDS, tileFlocks, birdPose } from './birds.js';
import { cardTree, treeAtlasTexture, treeAtlasPixels, speciesShader, clearTreeAtlas, fillTreeAtlas } from './trees.js';
import { createGroundCover } from './groundcover.js';
import { createVolumetricClouds, synthesiseCloudGround, DECK_OFFSET } from './volumetric-clouds.js';
import { createTerrainShadows, TERRAIN_SHADOW } from './terrain-shadows.js';
import { createObjectShadows, CASTER_LAYER } from './object-shadows.js';
import { createTerrainOcclusion, TERRAIN_OCCLUSION } from './terrain-occlusion.js';
import { timeOfDay, PRESET_HOURS } from './time-of-day.js';
import { createNightSky, MOON } from './night-sky.js';
import { makePaved, runwayUv } from './pavement.js';
import { airfieldGroundsShader } from './airfield-grounds.js';

const CALM_SOCK = Object.freeze({ x: 0, z: 0, speed: 0, time: 0 });

const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// It starts where the valley's forest, which once drew first from it, left it
// (see FOREST_SEEDS), so the villages and clouds stay where they were.
let randomSeed = 1243213867;
function random() { randomSeed = (Math.imul(randomSeed, 1664525) + 1013904223) | 0; return (randomSeed >>> 0) / 4294967296; }
// The regions' scenery draws from its own sequence, so the original valley's
// forest, villages and clouds stay exactly where they were.
let regionSeed = 1688954323;
function regionRandom() { regionSeed = (Math.imul(regionSeed, 1664525) + 1013904223) | 0; return (regionSeed >>> 0) / 4294967296; }
// And the outer regions beyond the Divide draw from a third, so neither moves.
let outerSeed = 5550113;
function outerRandom() { outerSeed = (Math.imul(outerSeed, 1664525) + 1013904223) | 0; return (outerSeed >>> 0) / 4294967296; }
// The clouds draw from where the villages left the three sequences, so they stay
// where they were while the villages are built later, behind the main menu.
const CLOUD_SEEDS = Object.freeze([586911337, 1644821739, -620414671]);
function withSeeds(seeds, build) {
  const saved = [randomSeed, regionSeed, outerSeed];
  [randomSeed, regionSeed, outerSeed] = seeds;
  try { return build(); } finally { [randomSeed, regionSeed, outerSeed] = saved; }
}
const { x: airportX, z: airportZ, elevation: airportY } = AIRFIELD;
export { groundHeight };

// Alpine air: the haze pools in the valley and thins with height, so peaks stand
// clear above a hazy lake, and it warms slightly on the side the sun is on.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogView;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogView = mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
uniform vec3 fogColor;
varying vec3 vFogView;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear;
uniform float fogFar;
#endif
#endif
`;
// Aerial perspective: a thin layer of blue scattered light that thickens with
// distance (away from the sun), so ridge behind ridge recedes into blue as in real
// mountain air, even on a clear day when the haze itself is light. Looking towards
// the sun it stays warm. Its colour is the haze colour shifted towards blue, so
// overcast greys and golden-hour peach shift by the same proportion.
export const AERIAL = Object.freeze({ near: 4000, far: 25000, amount: .25, tint: Object.freeze([.72, .87, 1.18]) });
THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  float fogDistance = length(vFogView);
  vec3 fogTint = fogColor;
  #ifdef FOG_EXP2
    vec3 fogRay = (vec4(vFogView, 0.) * viewMatrix).xyz;
    float fogRise = .00062 * fogRay.y;
    float fogLayer = exp(-.00062 * (cameraPosition.y - 520.)) * (abs(fogRise) < .001 ? 1. : (1. - exp(-fogRise)) / fogRise);
    float fogFactor = 1. - exp(-fogDensity * fogDensity * fogDistance * fogDistance * clamp(fogLayer, .3, 2.2));
    float fogSun = pow(max(dot(normalize(vec3(fogRay.x, 0., fogRay.z) + 1e-4), vec3(-.622, 0., -.783)), 0.), 6.);
    fogTint *= mix(vec3(1.), vec3(1.09, 1.03, .9), fogSun * .8);
    float aerial = smoothstep(${AERIAL.near}., ${AERIAL.far}., fogDistance) * (1. - fogSun);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * vec3(${AERIAL.tint.join(', ')}), aerial * ${AERIAL.amount});
    fogTint *= mix(vec3(1.), vec3(${AERIAL.tint.join(', ')}), aerial);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, fogDistance);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTint, fogFactor);
#endif
`;

// Fresh snow: under an overcast sky a dusting reaches below the usual snow line,
// lying patchy on the gentler ground. 0 in other weathers (see setWeather).
export const FRESH_SNOW = Object.freeze({ clear: 0, golden: 0, overcast: 1, drop: 500 });
// Alpenglow: in the low golden-hour sun the high snow facing it glows pink.
export const ALPENGLOW = Object.freeze({ clear: 0, golden: 1, overcast: 0, from: 1500, full: 2100, color: Object.freeze([.7, .24, .32]) });
// The synthesised ground textures (src/terrain-surfaces.js), made the first time Balanced or High needs them.
let surfaces = null;
const SURFACE_MEAN_FALLBACK = { grass: [.12, .19, .05], dry: [.26, .21, .09] };
/** Turns the textured ground on or off for the terrain `material`, synthesising the textures the first time. */
function texturedGround(material, on) {
  if (on && !surfaces) useSurfaces(synthesiseSurfaces());
  if (Boolean(material.defines?.TERRAIN_TEXTURES) === on) return;
  material.defines ??= {};
  if (on) material.defines.TERRAIN_TEXTURES = 1; else delete material.defines.TERRAIN_TEXTURES;
  material.needsUpdate = true;
}
function useSurfaces(made) { surfaces = made; terrainWeather.terrainAlbedo.value = surfaces.albedo; terrainWeather.terrainNormal.value = surfaces.normal; }
/**
 * Synthesise the ground textures in a worker started by `start` (surface-worker.js), handing them to `ready` when
 * they arrive unless they were made meanwhile. True while the worker is at it.
 */
function surfacesInWorker(start, ready) {
  let worker;
  try { worker = start?.(); } catch { worker = null; }
  if (!worker || surfaces) return () => false;
  let busy = true;
  worker.onmessage = ({ data }) => { busy = false; worker.terminate(); if (!surfaces) { useSurfaces(surfaceTextures(data)); ready(); } };
  worker.onerror = event => { event.preventDefault?.(); busy = false; worker.terminate(); };
  worker.postMessage(null);
  return () => busy;
}
const terrainWeather = { terrainAlbedo: { value: null }, terrainNormal: { value: null }, alpineSnow: { value: 0 }, alpineGlow: { value: 0 }, alpineSun: { value: new THREE.Vector3(0, 1, 0) } };

const terrainShader = /* glsl */`
uniform float alpineSnow, alpineGlow;
uniform vec3 alpineSun;
varying vec3 vAlpinePosition;
varying vec3 vAlpineNormal;
varying float vAlpineRelief;
float alpineHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float alpineNoise(vec2 p) { vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(alpineHash(i),alpineHash(i+vec2(1,0)),f.x),mix(alpineHash(i+vec2(0,1)),alpineHash(i+1.),f.x),f.y); }
`;

function makeTerrainMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .96, metalness: 0, dithering: true });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, terrainWeather);
    shader.vertexShader = 'attribute float relief; varying float vAlpineRelief; varying vec3 vAlpinePosition; varying vec3 vAlpineNormal;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpinePosition=(modelMatrix*vec4(position,1.)).xyz; vAlpineNormal=normal; vAlpineRelief=relief;');
    shader.fragmentShader = terrainShader + borealMaskShader + surfaceShader(surfaces?.mean ?? SURFACE_MEAN_FALLBACK) + farmlandShader + airfieldGroundsShader() + graniteShader + glacierShader + cirqueShader + meadowShader + riverBankShader + canopyShader + vineyardShader + cityShader + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      vec3 p=vAlpinePosition;
      float grain=alpineNoise(p.xz*.032);
      float detail=alpineNoise(p.xz*.18);
      float strata=sin(p.y*.095+alpineNoise(p.xz*.006)*8.)*.5+.5;
      float broad=alpineNoise(p.xz*.0015);
      float slope=1.-max(vAlpineNormal.y,0.);
      // Olive alpine pasture with drier, sun-cured patches, not lawn green.
      float pasture=alpineNoise(p.xz*.0042+19.);
      vec3 meadow=mix(vec3(.112,.19,.074),vec3(.25,.31,.125),broad);
      meadow=mix(meadow,vec3(.33,.33,.16),smoothstep(.55,.9,pasture)*.45);
      meadow*=.86+grain*.25+detail*.055;
      // The Mille Lacs (boreal.js): heath and bog between the woods, not pasture.
      float borealW=borealAt(p.xz);
      meadow=mix(meadow,vec3(${BOREAL.heath.join(',')})*(.8+grain*.3+detail*.1),borealW*.8);
      // Under the forest stands, the dappled floor of the woods; the open lowland is farmed in a patchwork of fields and hedgerows.
      // Vineyards on the sunny low slopes, under the woods and fields; the woods' cover is worked out once for both.
      float cover=canopyCover(p.xz,p.y,slope);
      meadow=vineyard(meadow,p,normalize(vAlpineNormal),slope,cover);
      #ifdef FARMLAND_DETAIL
        // Drifts of flowers across the open grass (meadows.js), under the woods and fields.
        meadow=meadowFlowers(meadow,p.xz,p.y,slope,cover);
      #endif
      meadow=canopy(meadow,p.xz,p.y,slope,grain,broad,pasture,cover);
      vec3 openGrass=meadow;
      meadow=farmland(meadow,p.xz,slope,p.y,grain);
      // The Vérane's shingle banks and the lusher grass along it (terrain.js).
      meadow=riverBanks(meadow,p.xz,p.y,grain);
      // Each field's own mown ground, with its rough and its worn shoulders, in place of the fields (airfield-grounds.js).
      meadow=airfieldGrounds(meadow,openGrass,p.xz,grain);
      vec3 rock=mix(vec3(.25,.262,.262),vec3(.45,.44,.405),grain*.63+strata*.2);
      rock*=.85+detail*.28;
      // Mountain relief finer than the mesh: buttresses and gullies some 60 m apart and knobs some 15 m apart, as ridged
      // noise, bent into the light below (the normal) and darkening the rock in their grooves, on the rock and steep
      // ground of the high ranges. Each fades out before it is under a few pixels, so it never shimmers.
      float facetFoot=fwidth(p.x)+fwidth(p.z);
      float buttress=1.-abs(alpineNoise(p.xz*.016+vec2(3.,9.))*2.-1.), knob=1.-abs(alpineNoise(p.xz*.07+vec2(41.,7.))*2.-1.);
      float buttressNear=1.-smoothstep(.25,.8,facetFoot*.016), knobNear=1.-smoothstep(.25,.8,facetFoot*.07);
      float facetRock=smoothstep(.1,.28,slope)*smoothstep(1050.,1450.,p.y);
      rock*=1.-((1.-buttress)*.22*buttressNear+(1.-knob)*.12*knobNear)*facetRock;
      float cliff=smoothstep(.15,.52,slope);
      cliff=max(cliff,smoothstep(1050.,1750.,p.y)*.65);
      // Shores: steep ground near the water is bare rock (sea cliffs, gorge walls, rocky lake shores), where grass
      // would not hold against the waves.
      float shoreRock=smoothstep(.1,.26,slope)*(1.-smoothstep(70.,170.,p.y+(broad-.5)*60.));
      cliff=max(cliff,shoreRock);
      // The Mille Lacs (boreal.js): ice-smoothed granite round every shore and on the knolls, warmer than the mountains' rock.
      cliff=max(cliff,borealGranite(p.xz,p.y));
      float scree=smoothstep(1120.,1620.,p.y)*(.36+broad*.35);
      // Scree fans where the steep ground meets the hollow at its foot (cirques.js).
      scree=max(scree,cirqueScree(p,slope,clamp(vAlpineRelief/30.,-1.,1.))*.85);
      float gully=0.,band=0.;
      #ifdef TERRAIN_TEXTURES
        // Real surfaces: grass and dry-grass detail over the meadow colour (which carries the fields, woods and
        // vineyards), rock projected from three sides on cliffs, loose scree on the high slopes.
        surfaceDistance=length(vViewPosition);
        vec3 surfaceN=normalize(vAlpineNormal);
        vec3 rockW=pow(abs(surfaceN),vec3(4.)); rockW/=rockW.x+rockW.y+rockW.z;
        float dryW=smoothstep(.45,.85,pasture);
        // Mountains read as rock: above the alpine meadows open slopes turn to rock and scree, rock bands step across
        // the slopes and gullies run down them; where rock meets grass the rock's own relief decides the edge, so it
        // breaks through in outcrops rather than fading in.
        gully=alpineGully(p.xz,slope);
        band=alpineBand(p,slope);
        float alpine=smoothstep(${MOUNTAIN.alpineFrom}.,${MOUNTAIN.alpineTo}.,p.y+(broad-.5)*260.);
        float rocky=max(cliff,smoothstep(.08,.3,slope)*max(alpine*.95,band*.6));
        rocky=max(rocky,gully*.6);
        if(rocky>.01&&rocky<.99)rocky=smoothstep(.3,.7,rocky+(rockRelief(p.xz)-.5)*.55);
        cliff=clamp(rocky,0.,1.);
        scree*=1.-band*.6;
        // The texture's tufts and hollows, exaggerated a little so they still read from cruise height.
        // Crops carry their own rows and tramlines (farmland.js), so the grass texture stands back from them.
        meadow*=mix(pow(mix(surfaceAlbedo(GRASS_LAYER,p.xz,${SURFACE_TILE.grass}.)*GRASS_DETAIL,surfaceAlbedo(DRY_LAYER,p.xz,${SURFACE_TILE.dry}.)*DRY_DETAIL,dryW),vec3(1.6))*.9,vec3(1.),farmCrop*.8);
        if(cliff>.01)rock=rockAlbedo(p,rockW)*(.92+strata*.16)*(1.-gully*.3)*(1.-band*.12);
        rock*=mix(vec3(1.),vec3(${BOREAL.granite.join(',')}),borealW);
        vec3 ground=mix(meadow,rock,cliff);
        if(scree>.01)ground=mix(ground,surfaceAlbedo(SCREE_LAYER,p.xz,${SURFACE_TILE.scree}.),scree);
      #else
        rock*=mix(vec3(1.),vec3(${BOREAL.granite.join(',')}),borealW);
        vec3 ground=mix(meadow,rock,cliff);
        ground=mix(ground,rock,scree);
      #endif
      float snowDrop=alpineSnow*${FRESH_SNOW.drop}.;
      // Snow lies where snow lies. It drifts into hollows and gullies and is scoured off the ridges and crests
      // (relief: + in a hollow, - on a ridge), and it lies lower on the shaded faces than on those facing the sun.
      vec3 snowN=normalize(vAlpineNormal);
      float snowTilt=length(snowN.xz), hollow=clamp(vAlpineRelief/30.,-1.,1.);
      vec2 snowFall=snowTilt>.01?snowN.xz/snowTilt:vec2(0.,1.);
      float sunny=dot(snowFall,normalize(alpineSun.xz+vec2(1e-4)))*smoothstep(.03,.2,snowTilt);
      // (Finer noise in the line breaks up the straight edges the coarse mesh's relief would draw.)
      float snowEdge=alpineNoise(p.xz*.021+7.)-.5;
      float snow=smoothstep(1580.-snowDrop,1870.-snowDrop*.5,p.y+(broad-.5)*330.+grain*38.+snowEdge*120.-sunny*190.+hollow*170.);
      // Wind-scoured crests: above the treeline the ridges go bare rock, a dark line drawn along every crest.
      snow*=1.-smoothstep(.15,.55,-hollow)*smoothstep(1650.,1950.,p.y)*.8;
      // Couloirs: on the steep faces snow survives where it gathers, in the gullies and in patches between ribs of
      // bare rock (the patches fade to their average once they are under a few pixels).
      float couloirNoise=mix(alpineNoise(p.xz*.013+31.),.5,smoothstep(.15,.5,fwidth(p.x)*.013+fwidth(p.z)*.013));
      float couloir=smoothstep(.45,.7,couloirNoise*.75+max(hollow,0.)*.6);
      // Below the usual line the fresh snow is a thin, patchy dusting.
      float dusting=alpineSnow*(1.-smoothstep(1500.,1700.,p.y));
      snow*=mix(1.,.45+.45*smoothstep(.35,.75,grain*.7+detail*.3),dusting);
      // Calmeterre's paved plots and yards grey the ground under the city (city.js).
      ground=cityGround(ground,p.xz,p.y,slope,grain);
      snow*=1.-smoothstep(.40,.77,slope)*(1.-couloir*.8);
      // On the middling slopes the ribs between the couloirs are swept thinner.
      snow*=1.-smoothstep(.16,.36,slope)*(1.-couloir)*.55;
      vec3 snowColor=mix(vec3(.69,.79,.84),vec3(.97,.98,.98),grain*.3+max(vAlpineNormal.y,0.)*.7);
      // Sand and shingle only where the shore is gentle, and only in some coves, not round every lake and island.
      float beach=(1.-smoothstep(12.,38.,p.y))*(1.-smoothstep(.05,.14,slope))*smoothstep(.22,.48,broad)*(1.-borealW);
      #ifdef TERRAIN_TEXTURES
        // Steep faces shed their snow: dark rock walls stand between the snowfields.
        snow*=1.-smoothstep(.26,.52,slope)*.88*(1.-couloir*.75);
        if(snow>.01){snowColor=surfaceAlbedo(SNOW_LAYER,p.xz,${SURFACE_TILE.snow}.)*mix(vec3(.86,.9,.95),vec3(1.06),max(vAlpineNormal.y,0.));ground=mix(ground,snowColor,snow);}
        if(beach>.01)ground=mix(ground,surfaceAlbedo(SAND_LAYER,p.xz,${SURFACE_TILE.sand}.),beach*.72);
      #else
        ground=mix(ground,snowColor,snow);
        ground=mix(ground,vec3(.40,.44,.30)*( .9+grain*.17),beach*.72);
      #endif
      // La Calotte's outlet glaciers (glaciers.js): firn, bare blue ice, crevasses, seracs and moraines.
      ground=glacierSurface(ground,p,slope,grain,detail,snowColor);
      // The cirque glaciers in the high bowls of every range (cirques.js).
      ground=cirqueGlacier(ground,p,slope,hollow,grain,detail);
      diffuseColor.rgb*=ground;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */`
      #include <normal_fragment_maps>
      float alpineBump = grain * 1.4 + detail * .19 + strata * cliff * .45 - gully * 1.2 + band * 1.4;
      // The rock's own relief, finer than the mesh (cirques.js mountainRelief, see buttress above), where it is rock
      // rather than snow: its slope from world-space differences tilts the normal, smoothly from pixel to pixel.
      // (Balanced and High only: Performance keeps to the mesh's own light.)
      float facetAmount = facetRock * (1. - snow * .7);
      #ifndef FARMLAND_DETAIL
        facetAmount = 0.;
      #endif
      if (facetAmount > .01) {
        float h0 = mountainRelief(p.xz, buttressNear, knobNear);
        vec2 facetSlope = vec2(mountainRelief(p.xz + vec2(1.5, 0.), buttressNear, knobNear) - h0, mountainRelief(p.xz + vec2(0., 1.5), buttressNear, knobNear) - h0) / 1.5 * facetAmount;
        normal = normalize(normal - (viewMatrix * vec4(facetSlope.x, 0., facetSlope.y, 0.)).xyz);
      }
      vec3 alpineDx = dFdx(-vViewPosition), alpineDy = dFdy(-vViewPosition);
      vec3 alpineR1 = cross(alpineDy,normal), alpineR2 = cross(normal,alpineDx);
      float alpineDet = dot(alpineDx,alpineR1);
      vec3 alpineGradient = sign(alpineDet) * (dFdx(alpineBump)*alpineR1 + dFdy(alpineBump)*alpineR2);
      normal = normalize(abs(alpineDet)*normal - alpineGradient);
      #ifdef TERRAIN_TEXTURES
        // Each surface's normal map bends the ground's normal (already shaped by the broad relief), blended as its
        // colour was.
        vec3 bend=mix(flatBend(surfaceNormal(GRASS_LAYER,p.xz,${SURFACE_TILE.grass}.)),flatBend(surfaceNormal(DRY_LAYER,p.xz,${SURFACE_TILE.dry}.)),dryW)*.8;
        if(cliff>.01)bend=mix(bend,rockBend(p,rockW)*1.2,cliff);
        if(scree>.01)bend=mix(bend,flatBend(surfaceNormal(SCREE_LAYER,p.xz,${SURFACE_TILE.scree}.)),scree);
        if(snow>.01)bend=mix(bend,flatBend(surfaceNormal(SNOW_LAYER,p.xz,${SURFACE_TILE.snow}.))*.6,snow);
        if(beach>.01)bend=mix(bend,flatBend(surfaceNormal(SAND_LAYER,p.xz,${SURFACE_TILE.sand}.)),beach*.72);
        bend*=1.-glacierIce*.75;
        normal=normalize(mat3(viewMatrix)*normalize(normal*mat3(viewMatrix)+bend));
      #endif
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`
      #include <emissivemap_fragment>
      // The snow facing the low sun glows, strongest on the highest summits.
      float alpineFacing = max(dot(normalize(vAlpineNormal), alpineSun), 0.);
      totalEmissiveRadiance += vec3(${ALPENGLOW.color.join(', ')}) * alpineGlow * snow * alpineFacing * smoothstep(${ALPENGLOW.from}., ${ALPENGLOW.full}., p.y);
    `);
  };
  return mat;
}

// Detail by distance from the camera to a tile's nearest edge: [distance, index step].
const FOREST_RANGE = { high: 16000, medium: 12500, low: 8500 };
// Beyond this a stand's trees are drawn with fewer triangles (see treeGeometries).
export const FOREST_FAR = 7000;
const TERRAIN_LOD = { high: [[9000, 1], [22000, 2], [Infinity, 4]], medium: [[16000, 2], [Infinity, 4]], low: [[7500, 2], [Infinity, 4]] };

// Tiles keep full detail (104 segments, 84.6 m) only within reach of the step-1
// and step-2 meshes; everywhere else a tile is its 26-segment mesh, the very
// vertices of its step-4 mesh. So the resident terrain stays bounded however
// large the world grows: full tiles are built as the camera comes within
// FULL_RANGE (plus a lead) and dropped again past it (plus a lag).
export const SEGMENTS = 104, COARSE_STEP = 4;
const SKIRT_DEPTH = 160;
export const FULL_RANGE = Object.fromEntries(Object.entries(TERRAIN_LOD).map(([quality, lod]) => [quality, lod.filter(([, step]) => step < COARSE_STEP).at(-1)[0]]));
export const FULL_LEAD = 2500, FULL_LAG = 8000;
const URGENT = 4000;

export function tileIndices(segments, step) {
  const row = segments + 1, indices = [];
  for (let z = 0; z < segments; z += step) for (let x = 0; x < segments; x += step) {
    const a = z * row + x, b = a + step, c = a + step * row, d = c + step;
    indices.push(a, c, b, b, c, d);
  }
  // A curtain hangs from just under every tile edge (a metre down, so it never
  // fights the surface for the same pixels), and a coarser neighbour never opens
  // a crack to the sky. Both windings: it is seen from either side.
  for (let k = 0; k < 4; k++) for (let i = 0; i < segments; i += step) {
    const a = row * row + k * row + i, b = a + step, sa = a + 4 * row, sb = sa + step;
    indices.push(a, sa, b, b, sa, sb, a, b, sa, b, sb, sa);
  }
  return new THREE.Uint16BufferAttribute(indices, 1);
}
const FULL_INDICES = { 1: tileIndices(SEGMENTS, 1), 2: tileIndices(SEGMENTS, 2), 4: tileIndices(SEGMENTS, 4) };
const COARSE_INDICES = tileIndices(SEGMENTS / COARSE_STEP, 1);

/** Tile (tx, tz) sampled every `step` vertices of the one world grid. */
export function tileGeometry(tx, tz, step) {
  const building = buildTile(tx, tz, step);
  let next;
  while (!(next = building.next()).done);
  return next.value;
}
// Sampling and vertex assembly yield every few rows, so a frame can stop
// part way through either phase of a tile.
export function* buildTile(tx, tz, step) {
  const spacing = WORLD.tileSize / SEGMENTS, segments = SEGMENTS / step, row = segments + 1, heights = new Float32Array((row + 2) * (row + 2));
  const edge = [i => i, i => segments * row + i, i => i * row, i => i * row + segments];
  // One extra ring of heights gives every edge vertex the same normal as its
  // neighbour tile's, so light is continuous across the seams.
  // Vertices sit on one world grid, so tiles compute their shared edges bit for bit alike.
  const gx = i => WORLD.minX + (tx * SEGMENTS + i * step) * spacing, gz = j => WORLD.minZ + (tz * SEGMENTS + j * step) * spacing;
  for (let j = -1; j <= row; j += 8) {
    const count = Math.min(8, row - j + 1);
    heightGrid(heights.subarray((j + 1) * (row + 2)), WORLD.minX, WORLD.minZ, spacing, spacing, row + 2, count, groundHeight, tx * SEGMENTS - step, tz * SEGMENTS + j * step, step);
    yield;
  }
  const vertices = row * row + 8 * row, position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3), relief = new Float32Array(vertices);
  const at = (i, j) => heights[(j + 1) * (row + 2) + i + 1];
  for (let j = 0; j < row; j++) {
    for (let i = 0; i < row; i++) {
      const v = (j * row + i) * 3, nx = at(i - 1, j) - at(i + 1, j), nz = at(i, j - 1) - at(i, j + 1), ny = 2 * spacing * step, length = Math.hypot(nx, ny, nz);
      position[v] = gx(i); position[v + 1] = at(i, j); position[v + 2] = gz(j);
      normal[v] = nx / length; normal[v + 1] = ny / length; normal[v + 2] = nz / length;
      // How far the ground here lies below its four neighbours' mean, per 100 m: + in a hollow or gully, - on a ridge.
      relief[j * row + i] = ((at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) / 4 - at(i, j)) / (spacing * step) * 100;
    }
    if ((j + 1) % 8 === 0) yield;
  }
  for (const [layer, drop] of [[0, 1], [4, SKIRT_DEPTH]]) for (let k = 0; k < 4; k++) for (let i = 0; i < row; i++) {
    const from = edge[k](i) * 3, to = (row * row + (layer + k) * row + i) * 3;
    position[to] = position[from]; position[to + 1] = position[from + 1] - drop; position[to + 2] = position[from + 2];
    normal[to] = normal[from]; normal[to + 1] = normal[from + 1]; normal[to + 2] = normal[from + 2];
    relief[to / 3] = relief[from / 3];
  }
  return tileFrom(position, normal, step, relief);
}
/** A tile's geometry from its vertex positions, normals and relief (built here or in terrain-worker.js). */
function tileFrom(position, normal, step, relief) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geom.setAttribute('relief', new THREE.BufferAttribute(relief ?? new Float32Array(position.length / 3), 1));
  geom.setIndex(step === 1 ? FULL_INDICES[1] : COARSE_INDICES);
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Full-detail tiles built in a worker (terrain-worker.js, started by `start`),
 * so neither the start nor flying over new ground waits on them: request(mesh)
 * asks for a tile once, and take() hands back the tiles that have arrived as
 * [mesh, geometry]. Null without a worker; a failed worker stops taking requests.
 */
function tileWorker(start) {
  let worker;
  try { worker = start?.(); } catch { worker = null; }
  if (!worker) return null;
  const asked = new Map(), arrived = [];
  let failed = false;
  worker.onmessage = ({ data: { key, position, normal, relief } }) => {
    const mesh = asked.get(key);
    if (mesh) { asked.delete(key); arrived.push([mesh, tileFrom(position, normal, 1, relief)]); }
  };
  // A failed worker hands its tiles back unbuilt, for the main thread to build.
  worker.onerror = event => { event.preventDefault?.(); failed = true; for (const mesh of asked.values()) arrived.push([mesh, null]); asked.clear(); worker.terminate(); };
  return {
    get working() { return !failed; },
    get waiting() { return asked.size > 0 || arrived.length > 0; },
    request(mesh) {
      const { tx, tz } = mesh.userData, key = tz * WORLD.tiles + tx;
      if (failed || asked.has(key)) return;
      asked.set(key, mesh); worker.postMessage({ key, tx, tz });
    },
    take: () => arrived.splice(0),
  };
}

/**
 * The stands' worker (stand-worker.js): asked for a stand ({ key, layer, i, j }), it
 * plants the cell's trees off the main thread; take() returns [stand, trees] for those
 * planted since, and reclaim() hands back the stands still out, for the main thread.
 * Without a worker, or once it fails, it is null or not `working`.
 */
export function standWorker(start, failed = () => {}) {
  let worker;
  try { worker = start?.(); } catch { worker = null; }
  if (!worker) return null;
  const asked = new Map(), arrived = [];
  let working = true;
  worker.onmessage = ({ data: { key, trees } }) => {
    const stand = asked.get(key);
    if (stand) { asked.delete(key); arrived.push([stand, trees]); }
  };
  worker.onerror = event => { event.preventDefault?.(); working = false; asked.clear(); worker.terminate(); failed(); };
  return {
    get working() { return working; },
    get waiting() { return asked.size > 0 || arrived.length > 0; },
    request(stand) {
      if (!working || asked.has(stand.key)) return;
      asked.set(stand.key, stand); worker.postMessage({ key: stand.key, layer: stand.layer.index, i: stand.i, j: stand.j });
    },
    take: () => arrived.splice(0),
    reclaim() { const out = [...asked.values()]; asked.clear(); return out; },
  };
}

// Coarse tiles are drawn in blocks of BLOCK x BLOCK, one draw each; a block with
// any full tile in it draws its tiles one by one instead.
const BLOCK = 2;
function terrain(scene) {
  const material = makeTerrainMaterial(), { tiles, tileSize: size } = WORLD, meshes = [], blocks = [];
  for (let tz = 0; tz < tiles; tz++) for (let tx = 0; tx < tiles; tx++) {
    const coarse = tileGeometry(tx, tz, COARSE_STEP), mesh = new THREE.Mesh(coarse, material);
    mesh.receiveShadow = true; mesh.visible = false;
    mesh.userData = { tx, tz, coarse, full: null, wet: markWet(new Uint8Array(CELLS * CELLS), coarse, COARSE_STEP), center: new THREE.Vector2(WORLD.minX + (tx + .5) * size, WORLD.minZ + (tz + .5) * size) };
    meshes.push(mesh);
    scene.add(mesh);
  }
  for (let bz = 0; bz < tiles; bz += BLOCK) for (let bx = 0; bx < tiles; bx += BLOCK) {
    const members = meshes.filter(m => m.userData.tx >= bx && m.userData.tx < bx + BLOCK && m.userData.tz >= bz && m.userData.tz < bz + BLOCK);
    const block = new THREE.Mesh(mergeGeometries(members.map(m => m.userData.coarse)), material);
    block.receiveShadow = true; block.userData.members = members;
    blocks.push(block);
    scene.add(block);
  }
  return { meshes, blocks };
}

// Water is drawn only over the cells (one coarse quad, 338 m) where the terrain
// drawn there can dip below it, not as one plane across the whole world that the
// terrain mostly hides: that plane cost the GPU its full water shading, shore
// height included, for every hidden pixel. A cell is wet when any quad in it has
// a vertex at or below the water. A full tile's vertices include its coarse ones,
// so sharpening only adds wet cells, and a tile keeps them once it has them.
export const CELLS = SEGMENTS / COARSE_STEP;
// The sun's shadow map: texels a side, the room left around the aircraft's
// reach for moving parts, and the normal offset per metre of texel (1.5 m for
// the old 0.88 m texels: 1,800 m over 2,048).
export const SHADOW_MAP = 1024, SHADOW_ROOM = 1.15, SHADOW_NORMAL_BIAS = 1.5 / (1800 / 2048);
export function markWet(wet, geometry, step) {
  const segments = SEGMENTS / step, row = segments + 1, span = COARSE_STEP / step, y = geometry.attributes.position.array;
  for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) {
    if (y[(j * row + i) * 3 + 1] > WATER_LEVEL) continue;
    // The (up to) four quads that share this vertex.
    for (let q = Math.max(0, j - 1); q <= Math.min(segments - 1, j); q++)
      for (let p = Math.max(0, i - 1); p <= Math.min(segments - 1, i); p++) wet[Math.floor(q / span) * CELLS + Math.floor(p / span)] = 1;
  }
  return wet;
}
/** One quad per wet cell on a shared world grid (no T-junctions to crack), at the water level. */
const WATER_STRIDE = WORLD.tiles * CELLS + 1, waterIds = new Int32Array(WATER_STRIDE * WATER_STRIDE);
export function waterGeometry(tiles) {
  const size = WORLD.tileSize / CELLS;
  let cells = 0, vertices = 0;
  for (const { wet } of tiles) for (let k = 0; k < wet.length; k++) cells += wet[k];
  const position = new Float32Array(cells * 12), index = new Uint32Array(cells * 6);
  waterIds.fill(-1);
  const vertex = (gi, gj) => {
    const key = gj * WATER_STRIDE + gi;
    if (waterIds[key] < 0) { position[vertices * 3] = WORLD.minX + gi * size; position[vertices * 3 + 1] = WATER_LEVEL; position[vertices * 3 + 2] = WORLD.minZ + gj * size; waterIds[key] = vertices++; }
    return waterIds[key];
  };
  let n = 0;
  for (const { tx, tz, wet } of tiles) for (let r = 0; r < CELLS; r++) for (let c = 0; c < CELLS; c++) {
    if (!wet[r * CELLS + c]) continue;
    const gi = tx * CELLS + c, gj = tz * CELLS + r, a = vertex(gi, gj), b = vertex(gi + 1, gj), d = vertex(gi, gj + 1), e = vertex(gi + 1, gj + 1);
    index[n++] = a; index[n++] = d; index[n++] = b; index[n++] = b; index[n++] = d; index[n++] = e;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position.slice(0, vertices * 3), 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Each block already holds its four tiles' coarse vertices, so once the startup
 * work that reads a tile's own coarse geometry is done (the water cells and the
 * shore grid), the tile draws its stretch of the block's buffers instead of
 * keeping a copy: the same vertices and triangles, held once in memory and once
 * on the GPU. Its bounds stay its own, so it is culled as before.
 */
function shareCoarse(blocks) {
  for (const block of blocks) {
    const g = block.geometry, members = block.userData.members, perTile = g.index.count / members.length;
    members.forEach((mesh, k) => {
      const own = mesh.userData.coarse, view = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(g.attributes)) view.setAttribute(name, attribute);
      view.setIndex(g.index); view.setDrawRange(k * perTile, perTile);
      if (!own.boundingSphere) own.computeBoundingSphere();
      view.boundingSphere = own.boundingSphere.clone();
      if (mesh.geometry === own) mesh.geometry = view;
      mesh.userData.coarse = view;
      // The coarse index is shared by every tile: let go of it before disposing.
      own.setIndex(null); own.dispose();
    });
  }
}

/** Build a tile's full mesh until done (true) or out of time (false). */
function sharpenTile(mesh, until = Infinity) {
  if (mesh.userData.full) return true;
  const data = mesh.userData;
  data.building ??= buildTile(data.tx, data.tz, 1);
  let next;
  while (!(next = data.building.next()).done) if (performance.now() > until) return false;
  data.building = null;
  fullTile(mesh, next.value);
  return true;
}
/** Give a tile its full-detail geometry, and any water its sharper shore adds. */
function fullTile(mesh, geometry) {
  const data = mesh.userData;
  data.full = geometry;
  mesh.geometry = data.full;
  const wet = markWet(data.wet.slice(), data.full, 1);
  if (wet.some((w, k) => w !== data.wet[k])) { data.wet = wet; data.wetChanged = true; }
}
function softenTile(mesh) {
  if (!mesh.userData.full) return;
  mesh.geometry = mesh.userData.coarse;
  // The index buffers are shared by every tile: let go of one before disposing.
  mesh.userData.full.setIndex(null); mesh.userData.full.dispose(); mesh.userData.full = null;
}

// Water the lake shader may treat as deep without sampling the terrain. Both
// claims are checked against groundHeight by tests/world-regions.test.js.
export const DEEP_CHANNEL_SOUTH = 28000;
export function deepBasin(x, z) {
  const { basin } = SHAPES;
  return Math.hypot((x - basin.x) / basin.rx, (z - basin.z) / basin.rz) < .38 && basin.islands.every(([ix, iz, r]) => Math.hypot(x - ix, z - iz) > r * 1.3);
}
function deepBasinGlsl(p) {
  const { basin } = SHAPES, n = v => (Number.isInteger(v) ? `${v}.` : `${v}`);
  return [`length(vec2((${p}.x-(${n(basin.x)}))/${n(basin.rx)},(${p}.y-(${n(basin.z)}))/${n(basin.rz)})) < .38`,
    ...basin.islands.map(([ix, iz, r]) => `length(${p}-vec2(${n(ix)},${n(iz)})) > ${n(r * 1.3)}`)].join(' && ');
}

// The heart of the Mer d'Aurin, away from its islands, is deep as well.
export function deepSea(x, z) {
  const { sea } = SHAPES;
  return Math.hypot((x - sea.x) / sea.rx, (z - sea.z) / sea.rz) < .6 && sea.islands.every(([ix, iz, r]) => Math.hypot(x - ix, z - iz) > r * 1.3);
}
function deepSeaGlsl(p) {
  const { sea } = SHAPES, n = v => (Number.isInteger(v) ? `${v}.` : `${v}`);
  return [`length(vec2((${p}.x-(${n(sea.x)}))/${n(sea.rx)},(${p}.y-(${n(sea.z)}))/${n(sea.rz)})) < .6`,
    ...sea.islands.map(([ix, iz, r]) => `length(${p}-vec2(${n(ix)},${n(iz)})) > ${n(r * 1.3)}`)].join(' && ');
}

// The drawn terrain's heights for the lake's shore depth, one texel per vertex:
// the coarse grid (every tile, from the start) and the full-detail grid (a tile's
// texels once it has its full mesh; UNDRAWN until then). The lake interpolates
// the same two triangles per quad as the terrain mesh, so its shallows and foam
// follow the shoreline on screen. It used to evaluate the whole terrain height
// function per water pixel instead, which some GPUs run even where the branch
// around it is not taken.
export const GRID = WORLD.tiles * SEGMENTS + 1, COARSE_GRID = WORLD.tiles * CELLS + 1, UNDRAWN = 32768;
function heightTexture(size, fill) {
  const data = new Uint16Array(size * size).fill(THREE.DataUtils.toHalfFloat(fill));
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter; texture.generateMipmaps = false; texture.needsUpdate = true;
  return texture;
}
function copyHeights(data, size, tx, tz, segments, geometry) {
  const row = segments + 1, y = geometry.attributes.position.array;
  for (let j = 0; j < row; j++) {
    const start = (tz * segments + j) * size + tx * segments;
    for (let i = 0; i < row; i++) data[start + i] = THREE.DataUtils.toHalfFloat(y[(j * row + i) * 3 + 1]);
  }
}
export function shoreHeights(tiles) {
  const coarse = heightTexture(COARSE_GRID, UNDRAWN), full = heightTexture(GRID, UNDRAWN);
  for (const { tx, tz, coarse: geometry } of tiles) copyHeights(coarse.image.data, COARSE_GRID, tx, tz, CELLS, geometry);
  let uploaded = false;
  full.onUpdate = () => { uploaded = true; };
  /** Copy a tile's full-detail vertex heights into the full grid. */
  function write(tx, tz, geometry) {
    copyHeights(full.image.data, GRID, tx, tz, SEGMENTS, geometry);
    // Before the first upload the whole texture goes up anyway. three.js counts
    // update ranges in RGBA components, so a one-channel row counts four per texel.
    if (uploaded) for (let j = 0; j <= SEGMENTS; j++) full.addUpdateRange(((tz * SEGMENTS + j) * GRID + tx * SEGMENTS) * 4, (SEGMENTS + 1) * 4);
    full.needsUpdate = true;
  }
  return { coarse, full, write };
}
const drawnHeightGlsl = /* glsl */`
// The drawn terrain's height at p on a grid of heights: the quad under p and its
// triangle (a, c, b) or (b, c, d). undrawn is set when a corner has no height yet.
float drawnHeight(sampler2D grid, vec2 p, float spacing, int last, out bool undrawn) {
  vec2 g = (p - vec2(${WORLD.minX}., ${WORLD.minZ}.)) / spacing;
  ivec2 q = clamp(ivec2(floor(g)), ivec2(0), ivec2(last));
  vec2 f = clamp(g - vec2(q), 0., 1.);
  float a = texelFetch(grid, q, 0).r, b = texelFetch(grid, q + ivec2(1, 0), 0).r;
  float c = texelFetch(grid, q + ivec2(0, 1), 0).r, d = texelFetch(grid, q + ivec2(1, 1), 0).r;
  undrawn = max(max(a, b), max(c, d)) >= ${UNDRAWN}.;
  return f.x + f.y < 1. ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1. - f.x) + (b - d) * (1. - f.y);
}
`;

/** Surf on the southern seas: from what z (m) it starts, the depth of its breaking line and of the swell it rolls in over, and how far it is drawn. */
export const SURF = Object.freeze({ from: 42000, line: 4, depth: 14, reach: 11000 });
/**
 * The open sea (the Mer d'Aurin and the Îles de Kervenn, south of SURF.from): waves as [heading (degrees, where they
 * run to), wavelength (m), steepness (amplitude × wavenumber)], each moving at deep water's own speed. A long swell
 * rolling in from the south-west under a shorter wind sea; `wind` marks the waves whose crests break into whitecaps.
 * `state` scales the sea by weather: calm evenings, a working sea under the overcast.
 */
export const SEA = Object.freeze({
  waves: Object.freeze([[20, 220, .055], [35, 150, .05], [5, 95, .045], [60, 42, .07], [80, 27, .06], [45, 16, .05], [70, 9, .04]]),
  wind: 3, state: Object.freeze({ clear: .7, golden: .45, overcast: 1.05 }),
  deep: Object.freeze([.012, .055, .105]),
});
/** GLSL summing the sea's waves at `p`: their slope into `seaSlope`, the wind waves' crest (−1 to 1) into `seaCrest`. */
function seaWavesGlsl(p) {
  const windWaves = SEA.waves.slice(SEA.wind), windSum = windWaves.reduce((a, [, , s]) => a + s, 0);
  return SEA.waves.map(([heading, length, steep], i) => {
    const k = 2 * Math.PI / length, w = Math.sqrt(9.81 * k), a = THREE.MathUtils.degToRad(heading), dx = Math.sin(a), dz = Math.cos(a);
    const phase = `(${p}.x * ${(dx * k).toFixed(6)} + ${p}.y * ${(dz * k).toFixed(6)} - time * ${w.toFixed(4)} + ${(i * 1.7).toFixed(2)})`;
    return `{ float ph = ${phase}; seaSlope += vec2(${(dx * steep).toFixed(5)}, ${(dz * steep).toFixed(5)}) * filteredWave(ph);`
      + (i >= SEA.wind ? ` seaCrest += filteredWave(ph - 1.5708) * ${(steep / windSum).toFixed(4)};` : '') + ' }';
  }).join('\n          ');
}
function makeLake(sunDirection, geometry, shore) {
  const material = new THREE.ShaderMaterial({
    fog: true,
    defines: { ALPINE_SHORE: 1 },
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { time: { value: 0 }, sunDirection: { value: sunDirection.clone() }, sunColor: { value: new THREE.Color(0xfff4dc) }, waterColor: { value: new THREE.Color(0x127d89) }, skyColor: { value: new THREE.Color(0xa8cddd) }, waterLight: { value: 1 }, seaState: { value: SEA.state.clear } },
    ]),
    vertexShader: /* glsl */`
      varying vec3 vLakePosition;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vLakePosition = (modelMatrix * vec4(position,1.)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      uniform float time;
      uniform vec3 waterColor;
      uniform vec3 skyColor;
      uniform float waterLight;
      uniform float seaState;
      uniform sampler2D shoreHeights;
      uniform sampler2D coarseHeights;
      uniform vec3 sunColor;
      uniform vec3 sunDirection;
      #ifdef WATER_REFLECTION
        uniform sampler2D reflectionMap;
        uniform mat4 reflectionMatrix;
      #endif
      varying vec3 vLakePosition;
      #include <common>
      #include <fog_pars_fragment>
      ${cloudShadowGlsl}
      ${drawnHeightGlsl}
      // A Gaussian pixel footprint suppresses wave bands once their phase
      // changes too much across a pixel (especially at grazing angles).
      // Evaluate derivatives outside conditionals for every water fragment.
      float filteredWave(float phase) {
        vec2 footprint = vec2(dFdx(phase), dFdy(phase));
        return cos(phase) * exp(-.5 * dot(footprint, footprint));
      }
      void main() {
        vec2 p = vLakePosition.xz;
        vec3 toEye = cameraPosition-vLakePosition;
        float range = length(toEye);
        vec3 eye = toEye/range;
        // Each normal contribution follows its wave's travel direction, so
        // crests stay coherent rather than forming a crosshatched grid.
        // Broad overlapping swells keep the alpine lake calm. Fine crossing
        // waves looked like a woven surface from the flight cameras.
        float w1 = p.x*.017+p.y*.011+time*.65;
        float w2 = p.x*-.009+p.y*.023-time*.43;
        float w3 = p.x*.005+p.y*.007+time*.29;
        float near = 1.-smoothstep(500.,3800.,range);
        float c1 = filteredWave(w1), c2 = filteredWave(w2), c3 = filteredWave(w3);
        vec2 slope = vec2(.023,.015)*c1 + vec2(-.008,.021)*c2 + vec2(.009,.013)*c3;
        slope *= 1.-smoothstep(4000.,16000.,range)*.6;
        // The open sea: swell and wind waves far steeper than any lake's, and whitecaps where the wind sea breaks.
        float sea = smoothstep(${SURF.from}., ${SURF.from + 2000}., p.y), seaCrest = 0.;
        if (sea > 0.) {
          vec2 seaSlope = vec2(0.);
          ${seaWavesGlsl('p')}
          slope = mix(slope, seaSlope * seaState * (1. - smoothstep(9000., 30000., range) * .5), sea);
        }
        vec3 n = normalize(vec3(slope.x,1.,slope.y));
        float depth = 40.;
        #ifdef ALPINE_SHORE
          // The basin centre is always deep and the far shores are sub-pixel,
          // so only water near a shore reads the drawn terrain height.
          // The central channel and the basin's heart are both over 26 m deep,
          // which the flat 40 m depth already draws exactly (tests/world-regions).
          float valleyOffset = abs(p.x-sin(p.y*.00028)*480.-sin(p.y*.00074)*170.);
          bool shoreline = valleyOffset > 860. || p.y < -5600. || p.y > ${DEEP_CHANNEL_SOUTH}. || (abs(p.x-${airportX}.) < 680. && abs(p.y-(${airportZ}.)) < 1390.);
          if (${deepBasinGlsl('p')}) shoreline = false;
          if (${deepSeaGlsl('p')}) shoreline = false;
          if (shoreline && range < 11000.) {
            bool undrawn;
            float h = drawnHeight(shoreHeights, p, ${WORLD.tileSize / SEGMENTS}, ${GRID - 2}, undrawn);
            if (undrawn) h = drawnHeight(coarseHeights, p, ${WORLD.tileSize / CELLS}, ${COARSE_GRID - 2}, undrawn);
            depth = 10.-h;
          }
        #endif
        // Glacial water: pale turquoise over the shelves, deep teal-blue in the basin.
        float shelf = 1.-smoothstep(0.,26.,depth);
        vec3 deep = waterColor*vec3(.5,.66,.82);
        vec3 shallow = waterColor*vec3(1.3,1.42,1.18)+vec3(.035,.05,.03)*waterLight;
        vec3 bed = vec3(.43,.45,.34)*waterLight;
        vec3 body = mix(deep,shallow,shelf);
        body = mix(body,bed,(1.-smoothstep(0.,3.5,depth))*.5);
        // Offshore the sea is deep navy, not a lake's teal; it greens only over the coastal shelf.
        body = mix(body, vec3(${SEA.deep.join(', ')}) * (.3 + .7 * waterLight), sea * (1. - shelf) * .85);
        body *= .82+.18*max(sunDirection.y,0.);
        float cloudLight = 1.;
        #ifdef CLOUD_SHADOWS
          cloudLight = cloudShade(vLakePosition);
          body *= mix(1.,cloudLight,.55);
        #endif
        vec3 reflected = reflect(-eye,n);
        vec3 sky = mix(skyColor*1.02,skyColor*vec3(.74,.86,.99),clamp(reflected.y,0.,1.));
        float fresnel = .02+.98*pow(1.-max(dot(eye,n),0.),5.);
        float mirrorShare = clamp(fresnel*.9+.04,0.,1.);
        #ifdef WATER_REFLECTION
          // The real reflection: the scene drawn from the camera mirrored in the water (src/water-reflection.js),
          // bent by the swell, less so far off where it flattens. A calm lake mirrors a little more than glass would.
          vec4 mirrorAt = reflectionMatrix * vec4(vLakePosition, 1.);
          // A rough sea breaks the mirror: bent much further, and partly lost into the plain sky's colour.
          vec2 mirrorUv = mirrorAt.xy / mirrorAt.w + n.xz * (.006 + .03 * near) * (1. + sea * 3.);
          sky = mix(texture2D(reflectionMap, clamp(mirrorUv, .001, .999)).rgb, mix(skyColor * 1.02, skyColor * vec3(.74, .86, .99), .5), sea * .35);
          mirrorShare = clamp(fresnel * 1.05 + .1, 0., .96) * mix(1., .62, sea);
        #endif
        vec3 color = mix(body,sky,mirrorShare);
        vec3 h = normalize(eye+sunDirection);
        float glint = pow(max(dot(n,h),0.),220.)*.75+pow(max(dot(n,h),0.),32.)*.05;
        // A rough sea spreads the sun into a wide path of glitter.
        glint += sea * pow(max(dot(n,h),0.),48.) * .16 * seaState;
        // And sparkles: the sun itself caught on single wave facets, far brighter than the sky (the bloom spreads them).
        glint += sea * pow(max(dot(n,h),0.),900.) * 14. * seaState;
        color += sunColor*glint*(.35+.65*near)*cloudLight*cloudLight;
        // A soft lap of foam where the water meets the stones.
        float lap = depth+sin(time*1.4+p.x*.045+p.y*.037)*.12;
        float foam = (1.-smoothstep(.0,.45,lap))*smoothstep(-.3,.05,depth);
        color = mix(color,vec3(.88,.92,.9)*waterLight,foam*.4*near);
        // Whitecaps: the wind sea's steepest crests break white, in patches the gusts move across the sea.
        if (sea > 0.) {
          vec2 gust = p * .0045 + vec2(time * .02, time * -.013);
          float patches = sin(gust.x * 1.7 + sin(gust.y * 1.3)) * sin(gust.y * 2.1 + sin(gust.x * .9)) * .5 + .5;
          float whitecap = smoothstep(.45, .8, seaCrest) * smoothstep(.35, .8, patches) * smoothstep(.5, 1., seaState) * sea;
          color = mix(color, vec3(.9, .94, .96) * (.25 + .75 * waterLight), clamp(whitecap * (1. - smoothstep(6000., 16000., range)), 0., 1.) * .75);
        }
        // Surf on the southern seas (the Mer d'Aurin and the Îles de Kervenn): a white line breaking on the rocks
        // and the shores, and bands of swell rolling in over the shallows toward it, read from ${SURF.reach / 1000} km.
        if (sea > 0. && depth < ${SURF.depth}.) {
          float roll = sin(depth*1.3 - time*1.15 + (p.x*.7+p.y)*.0035)*.5+.5;
          // The breaking line is drawn from the air only: close by it would trace the shoreline's facets, and the lap of foam does that work.
          float surf = (1.-smoothstep(.6,${SURF.line}.,depth))*.85*smoothstep(400.,2200.,range) + (1.-smoothstep(2.,${SURF.depth}.,depth))*smoothstep(.62,.95,roll)*.45*smoothstep(300.,1500.,range);
          surf *= smoothstep(-.4,.3,depth)*sea*(1.-smoothstep(${Math.round(SURF.reach * .55)}.,${SURF.reach}.,range));
          color = mix(color,vec3(.93,.96,.97)*(.25+.75*waterLight),clamp(surf,0.,1.)*.8);
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  // Set after the merge, which would clone the texture and lose its updates.
  material.uniforms.shoreHeights = { value: shore.full }; material.uniforms.coarseHeights = { value: shore.coarse };
  return new THREE.Mesh(geometry, material);
}

// Every field, Alpine Field included: groves, woodland fill, hedgerows and farms keep
// off its runway, apron and approaches (the original core forest still keeps its own
// ellipse round Alpine Field). The test runs only for points within a field's
// reach, so it costs the scatter little.
const NETWORK = AIRPORTS.map(a => ({ airport: a, reach: a.runwayLength / 2 + 1900 }));
function nearAirport(x, z, test) {
  for (const { airport, reach } of NETWORK) if (Math.abs(x - airport.x) < reach && Math.abs(z - airport.z) < reach && test(airport, x, z)) return true;
  return false;
}
// The surveyed sites for future fields are kept clear the same way.
const SITES = AIRPORT_SITES.map(a => ({ airport: a, reach: a.runwayLength / 2 + 1900 }));
function nearSite(x, z, test) {
  for (const { airport, reach } of SITES) if (Math.abs(x - airport.x) < reach && Math.abs(z - airport.z) < reach && test(airport, x, z)) return true;
  return false;
}
/** On a field's pavement, apron or buildings, with 40 m to spare. */
function onAirfield(airport, x, z) {
  const { along, cross } = localCoordinates(airport, x, z), f = footprint(airport);
  return along > f.along[0] - 40 && along < f.along[1] + 40 && cross > f.cross[0] - 40 && cross < f.cross[1] + 40;
}

// regionAt(x, z)?.id for the forest, which asks it of hundreds of thousands of
// points: the same first match over REGIONS' bounds, without a callback for each
// region. (regions.js feeds the WebAssembly build, so it is left as it is;
// tests/landmark-lookup.test.js keeps the two equal.)
export function regionIdAt(x, z) {
  if (!inWorld(x, z)) return undefined;
  for (const r of REGIONS) { const b = r.bounds; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]) return r.id; }
  return undefined;
}

/** True for a tree at (x, z) on ground of height h that would stand in a farmed field. */
function inFarmedField(x, z, h) {
  return inField(x, z, () => 1 - 1 / Math.hypot(1, (groundHeight(x + 16, z) - h) / 16, (groundHeight(x, z + 16) - h) / 16), h);
}

/** Paints a geometry one colour, which the material multiplies by each tree's own. */
function painted(geometry, hex) {
  const c = new THREE.Color(hex), colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([c.r, c.g, c.b], i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * The two tree shapes, each a few crossed cards painted from the tree atlas
 * (see trees.js): three cards near the camera, two beyond the far range.
 */
export function treeGeometries() {
  return { conifer: cardTree('conifer', 3), broadleaf: cardTree('broadleaf', 3), coniferFar: cardTree('conifer', 2, 1), broadleafFar: cardTree('broadleaf', 2, 1) };
}

// Broadleaf woods fill the low ground and thin out up the slopes, gone above
// 1,150 m; some stands are mixed and some nearly pure. The pick hashes the
// tree's own position, so it draws nothing from any planting sequence.
export function broadleaf(x, y, z) {
  // Broadleaves gather in the light stands and give way to conifers in the dark ones (canopy.js standAt).
  const stand = standAt(x, z), byStand = 1.45 - 1.3 * smooth(.35, .72, stand);
  const share = Math.min(.95, .78 * (1 - smooth(420, 1150, y)) * (.3 + .7 * smooth(.25, .7, noise(x * .0009 + 41, z * .0009 + 17))) * byStand);
  return hash(Math.floor(x * 8), Math.floor(z * 8)) < share;
}

/** True for a tree at (x, z) on ground of height h that would stand in a vineyard (the cheap tests first). */
function inVineyard(x, z, h) {
  if (!mayBeVineyard(x, z, h)) return false;
  const gx = (groundHeight(x + 12, z) - h) / 12, gz = (groundHeight(x, z + 12) - h) / 12, l = Math.hypot(gx, 1, gz);
  return vineyardAt(x, z, h, -gx / l, 1 / l, -gz / l) > .3;
}

/** A seeded sequence like random(), as a function of its own. */
const sequence = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
// The valley's and the regions' forest draw from their own copies of the first
// two sequences, from the seeds they always started at, so they plant the same
// trees on the main thread or in a worker (forest-worker.js).
export const FOREST_SEEDS = Object.freeze({ valley: 784391, regions: 1928371 });

/**
 * Plant the valley's and the regions' forest: one list of trees per stand that
 * has any ([x, y, z, size, tone] each), the valley's 6 x 6 buckets first, then the
 * regions' tile cells. Pure: no three.js objects, so a worker can run it.
 */
export function plantForest() {
  const random = sequence(FOREST_SEEDS.valley), regionRandom = sequence(FOREST_SEEDS.regions);
  const buckets = Array.from({ length: 36 }, () => []);
  let count = 0;
  for (let attempts = 0; attempts < 195000 && count < 28200; attempts++) {
    const x = (random() - .5) * 19600, z = (random() - .5) * 26200;
    const h = groundHeight(x, z);
    if (h < 30 || h > 1480 || (h > 1180 && random() < smooth(1180, 1500, h))) continue;
    const ap = ((x - airportX) / 430) ** 2 + ((z - airportZ) / 890) ** 2;
    if (ap < 1.5) continue;
    // (edgeDetail: the woods' ragged outline, as canopy.js paints their floor.)
    if (fbm(x * .001, z * .001) + edgeDetail(x, z) < .29 || random() > .81) continue;
    const slope = Math.abs(groundHeight(x + 16, z) - h) / 16 + Math.abs(groundHeight(x, z + 16) - h) / 16;
    if (slope > 1.32 || inRiver(x, z)) continue;
    const ix = Math.min(5, Math.max(0, Math.floor((x + 9800) / 3267))), iz = Math.min(5, Math.max(0, Math.floor((z + 13100) / 4367)));
    buckets[iz * 6 + ix].push([x, h - 2, z, .6 + random() * 1.0, random()]); count++;
  }
  // The regions grow their own forest in tile-sized cells, so far cells can be
  // dropped by distance and the forest stays bounded as the world grows.
  const cell = WORLD.tileSize, cells = CORE.size / cell, regional = Array.from({ length: cells * cells }, () => []);
  for (let attempts = 0, planted = 0; attempts < 420000 && planted < 52000; attempts++) {
    const x = CORE.minX + regionRandom() * CORE.size, z = CORE.minZ + regionRandom() * CORE.size, chance = regionRandom(), tone = regionRandom(), size = regionRandom();
    if (Math.abs(x) < 9800 && Math.abs(z) < 13100) continue;
    // Woods gather in stands with open meadow between; the plateau keeps to groves.
    const open = regionIdAt(x, z) === 'eastern-plateau' ? .6 : .5;
    if (fbm(x * .0011 + 3, z * .0011 + 7) + edgeDetail(x, z) < open || chance > .9) continue;
    const h = groundHeight(x, z);
    if (h < 30 || h > 1480 || (h > 1180 && chance < smooth(1180, 1500, h))) continue;
    if (nearAirport(x, z, inProtectedArea)) continue;
    const slope = Math.abs(groundHeight(x + 16, z) - h) / 16 + Math.abs(groundHeight(x, z + 16) - h) / 16;
    if (slope > 1.32 || inRiver(x, z)) continue;
    const ix = Math.min(cells - 1, Math.floor((x - CORE.minX) / cell)), iz = Math.min(cells - 1, Math.floor((z - CORE.minZ) / cell));
    regional[iz * cells + ix].push([x, h - 2, z, .6 + size, tone]); planted++;
  }
  // Trees drawn where a church or castle or a farmed field now lies are left out after the draw, so every other tree keeps its place.
  const stands = [...buckets, ...regional].map(planted => planted.filter(([x, y, z]) => !onLandmark(x, z) && !inFarmedField(x, z, y + 2) && !nearFarmstead(x, z) && !inVineyard(x, z, y + 2)));
  return stands.filter(trees => trees.length);
}

/**
 * Plant the forest in a worker started by `start` (see world-workers.js), so the
 * first frames need not wait for it, and hand its stands to `done(stands, now)`;
 * without a worker (or if it fails) the main thread plants it, at once (now) or late.
 */
function plantForestAsync(start, done) {
  let worker;
  try { worker = start?.(); } catch { worker = null; }
  if (!worker) return done(plantForest(), true);
  worker.onmessage = ({ data: { lengths, values } }) => {
    worker.terminate();
    let k = 0;
    done(Array.from(lengths, n => Array.from({ length: n }, () => [values[k++], values[k++], values[k++], values[k++], values[k++]])), false);
  };
  worker.onerror = event => { event.preventDefault?.(); worker.terminate(); done(plantForest(), false); };
  worker.postMessage(null);
}

/**
 * The trees' atlas texture. With a worker (world-workers.js) it is painted there while
 * the world is built and starts clear, every tree cut out, until it arrives; `paint()`
 * paints it here at once if it has not (world finish() calls it before any flight).
 */
function treeAtlas(worker) {
  let texture = null, painted = true;
  try { if (worker && typeof OffscreenCanvas !== 'undefined') { texture = treeAtlasTexture(undefined, clearTreeAtlas()); painted = false; } } catch { texture = null; }
  if (!texture) return { texture: treeAtlasTexture(), paint() {} };
  let painter = null;
  const settle = pixels => { if (painted) return; painted = true; painter?.terminate(); fillTreeAtlas(texture, pixels ?? treeAtlasPixels()); };
  try {
    painter = worker();
    painter.onmessage = ({ data }) => settle(data);
    painter.onerror = event => { event.preventDefault?.(); settle(null); };
    painter.postMessage(null);
  } catch { settle(null); }
  return { texture, paint: () => settle(null) };
}

/** The forest's shared geometries and material, its stands added as they are planted (see addStands). */
function buildForest(scene, atlasWorker) {
  const geometries = treeGeometries(), atlas = treeAtlas(atlasWorker);
  // Painted foliage, cut out by its alpha; with multisampling its edges are smoothed rather than jagged.
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, vertexColors: true, map: atlas.texture, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide });
  const meshes = [];
  const addStands = stands => {
    const added = stands.map(trees => stand(geometries, material, trees));
    for (const mesh of added) { meshes.push(mesh); scene.add(mesh); }
    return added;
  };
  return { meshes, geometries, material, addStands, paintAtlas: atlas.paint };
}

/**
 * One stand of trees ([x, y, z, size, tone] each): an instanced draw of its
 * conifers carrying a second of its broadleaves as a child (or the other way
 * round when it has no conifers), so the pair shows, hides and goes together.
 */
function stand(geometries, material, trees) {
  const dummy = new THREE.Object3D(), color = new THREE.Color(), kinds = { conifer: [], broadleaf: [] };
  for (const tree of trees) kinds[(tree[5] ?? broadleaf(tree[0], tree[1] + 2, tree[2])) ? 'broadleaf' : 'conifer'].push(tree);
  const meshes = Object.entries(kinds).filter(([, list]) => list.length).map(([kind, list]) => {
    const mesh = new THREE.InstancedMesh(geometries[kind], material, list.length);
    list.forEach(([x, y, z, size, tone, , scale], i) => {
      dummy.rotation.y = tone * 8;
      // The atlas carries each species' own colours; the tint only shifts one tree from the next.
      if (kind === 'conifer') {
        dummy.position.set(x, y + 1, z); dummy.scale.set(size, size * (.95 + tone * .3), size);
        // Darker in the dark stands of spruce and fir.
        color.setHSL(.24 + tone * .08, .25, .74 + tone * .2 - smooth(.55, .75, standAt(x, z)) * .16);
      } else {
        // Broad crowns in fresher greens; one in nine is turning gold, and some of those russet. The tint
        // goes above white, so it can lift the green leaves' red: gold is green leaves with a third of their blue.
        const turn = hash(Math.floor(x * 8) + 7, Math.floor(z * 8) + 3), s = scale ?? .9 + size * .55;
        dummy.position.set(x, y + 1.5, z); dummy.scale.set(s * (1 + tone * .2), s * (.95 + tone * .25), s * (1 + tone * .2));
        if (turn < .04) color.setRGB(2 + tone * .3, .78, .3);
        else if (turn < .11) color.setRGB(1.75 + tone * .3, 1.12, .32);
        // Lighter and yellower in the stands of birch and young growth.
        else { const light = 1 - smooth(.25, .42, standAt(x, z)); color.setHSL(.2 + tone * .08 - light * .03, .3 + light * .1, .74 + tone * .18 + light * .12); }
      }
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, color);
    });
    mesh.computeBoundingSphere();
    Object.assign(mesh.userData, { fullCount: list.length, kind, geometries });
    return mesh;
  });
  if (meshes[1]) meshes[0].add(meshes[1]);
  return meshes[0];
}
/** Draws a stand's trees in full, or simpler when its nearest edge is `far` (FOREST_FAR) or more away. */
function standDetail(mesh, distance, far = FOREST_FAR) {
  for (const m of [mesh, ...mesh.children]) m.geometry = m.userData.geometries[distance < far ? m.userData.kind : `${m.userData.kind}Far`];
}
/** Draws a stand's first share of its trees, both kinds (Performance and Balanced draw fewer). */
function thinStand(mesh, density) {
  for (const m of [mesh, ...mesh.children]) m.count = Math.max(1, Math.floor(m.userData.fullCount * density));
}

// Beyond the Divide the forest is planted a cell (one terrain tile) at a time as
// the camera comes within range, each cell from its own seed, and dropped again
// once far behind: the same trees on every visit, and only the cells around the
// camera resident. Woods gather in stands; the lava tableland keeps to groves and
// the lowland farms to hedgerow woods.
const OUTER_OPEN = { 'western-highlands': .6, 'eastern-lowlands': .6, 'southern-coast': .57 };
export const OUTER_CELL = { attempts: 16000, trees: 2600, boreal: 2.2 };
/** True for the tiles beyond CORE, which plant their forest as the camera nears. */
export const outerCell = (i, j) => {
  const x = WORLD.minX + (i + .5) * WORLD.tileSize, z = WORLD.minZ + (j + .5) * WORLD.tileSize;
  return Math.max(Math.abs(x), Math.abs(z)) > CORE.maxX;
};
/** The trees of one outer cell, the same every time it is planted. */
export function outerTrees(i, j) {
  const planting = plantCell(i, j);
  let step;
  while (!(step = planting.next()).done);
  return step.value;
}
// Planting yields every few hundred attempts, so a frame can stop part way.
function* plantCell(i, j) {
  let seed = (Math.imul(i + 1, 73856093) ^ Math.imul(j + 1, 19349663)) | 0;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  const x0 = WORLD.minX + i * WORLD.tileSize, z0 = WORLD.minZ + j * WORLD.tileSize, trees = [];
  // The Mille Lacs' cells (boreal.js) are closed forest: more trees, down to the water, nearly all spruce and pine.
  const boreal = borealAt(x0 + WORLD.tileSize / 2, z0 + WORLD.tileSize / 2) > 0 || borealAt(x0, z0) > 0 || borealAt(x0 + WORLD.tileSize, z0 + WORLD.tileSize) > 0 || borealAt(x0 + WORLD.tileSize, z0) > 0 || borealAt(x0, z0 + WORLD.tileSize) > 0;
  const scale = boreal ? OUTER_CELL.boreal : 1;
  for (let attempts = 0; attempts < OUTER_CELL.attempts * scale && trees.length < OUTER_CELL.trees * scale; attempts++) {
    if (attempts % 500 === 499) yield;
    const x = x0 + rand() * WORLD.tileSize, z = z0 + rand() * WORLD.tileSize, chance = rand(), tone = rand(), size = rand();
    const w = boreal ? borealAt(x, z) : 0, open = OUTER_OPEN[regionIdAt(x, z)] ?? .55;
    if (fbm(x * .0011 + 3, z * .0011 + 7) + edgeDetail(x, z) < open + (BOREAL.forest[0] - open) * w || chance > .9) continue;
    const h = groundHeight(x, z);
    if (h < (w > .5 ? BOREAL.floor : 30) || h > 1480 || (h > 1180 && chance < smooth(1180, 1500, h))) continue;
    if (w > 0 && graniteAt(x, z, h) > .45) continue;
    if (glacierAt(x, z).ice > 0) continue;
    if (nearAirport(x, z, inProtectedArea) || nearSite(x, z, inProtectedArea) || onLandmark(x, z) || inCity(x, z) || onShoreHamlet(x, z) || inAurin(x, z) || inVauclair(x, z) || inPortSerein(x, z) || inAirportTown(x, z) || inVerdance(x, z) || inBellarive(x, z) || inSaintAubry(x, z) || inTowns(x, z)) continue;
    const slope = Math.abs(groundHeight(x + 16, z) - h) / 16 + Math.abs(groundHeight(x, z + 16) - h) / 16;
    if (slope > 1.32 || inFarmedField(x, z, h) || nearFarmstead(x, z) || inVineyard(x, z, h) || inRiver(x, z)) continue;
    trees.push(w > .5 ? [x, h - 2, z, .6 + size, tone, borealBirch(x, z)] : [x, h - 2, z, .6 + size, tone]);
  }
  return trees;
}

// Treelines along the farms' hedgerows and lanes (see hedgerowSpots), planted a
// quarter tile (HEDGE_CELL) at a time like the outer forest, but only within
// HEDGE_RANGE and drawn simpler beyond HEDGE_FAR: they are smaller trees, and
// many, so they keep closer to the camera.
export const HEDGE_RANGE = { high: 6000, medium: 4500, low: 3000 }, HEDGE_FAR = 3000;
export const HEDGE_CELL = WORLD.tileSize / 2, HEDGE_CELLS = WORLD.tiles * 2;
/** One hedge cell's trees ([x, y, z, size, tone, broadleaf] each), the same every time. */
export function* plantHedgerows(i, j) {
  const trees = [];
  for (const spots of hedgerowSpots(WORLD.minX + i * HEDGE_CELL, WORLD.minZ + j * HEDGE_CELL, HEDGE_CELL)) {
    for (const [x, z] of spots) {
      const h = groundHeight(x, z);
      // Flat ground is the most farmable there is, so ground too high or low to farm even flat needs no slope (two more heights).
      if (h < 24 || farmable(0, h) <= .5 || nearRoad(x, z) || nearFarmstead(x, z) || inRiver(x, z) || glacierAt(x, z).ice > 0) continue;
      if (farmable(1 - 1 / Math.hypot(1, (groundHeight(x + 16, z) - h) / 16, (groundHeight(x, z + 16) - h) / 16), h) <= .5) continue;
      if (nearAirport(x, z, inProtectedArea) || nearSite(x, z, inProtectedArea) || onLandmark(x, z) || inCity(x, z) || onShoreHamlet(x, z) || inAurin(x, z) || inVauclair(x, z) || inPortSerein(x, z) || inAirportTown(x, z) || inVerdance(x, z) || inBellarive(x, z) || inSaintAubry(x, z) || inTowns(x, z)) continue;
      const tone = hash(Math.floor(x * 4) + 13, Math.floor(z * 4) + 17), kind = hash(Math.floor(x * 4) + 29, Math.floor(z * 4) + 31);
      // Mostly oaks and limes, the odd poplar-like conifer; all a little smaller than the woods'.
      trees.push([x, h - 2, z, .45 + hash(Math.floor(x * 4) + 41, Math.floor(z * 4) + 43) * .45, tone, h < 1000 && kind < .86]);
    }
    yield;
  }
  return trees;
}
// The groves and orchards are planted row by row, so a stand drawing only its
// first share of trees would drop whole rows. Shuffled (the same way each
// time), any first share is spread evenly over the cell.
function shuffled(trees, i, j) {
  for (let k = trees.length - 1; k > 0; k--) {
    const m = Math.floor(hash(i * 7919 + k, j * 104729 + 17) * (k + 1));
    [trees[k], trees[m]] = [trees[m], trees[k]];
  }
  return trees;
}
// Their stands thin out towards the edge of their range, so the dense woods
// give way to the scattered forest over a kilometre or two, not at a line.
export const thinning = (distance, range) => 1 - .7 * smooth(range * .4, range, distance);

// Groves: near the camera the woodland floor (canopyAt) is filled with more
// trees, a jittered grid of them, so a stand is solid woods up close as well as
// from the air. Planted per GROVE_CELL within GROVE_RANGE, simpler beyond GROVE_FAR.
export const GROVE_RANGE = { high: 3800, medium: 2800, low: 1600 }, GROVE_FAR = 1500, GROVE_SPACING = 19;
export const GROVE_CELL = WORLD.tileSize / 4, GROVE_CELLS = WORLD.tiles * 4;
/** One grove cell's trees ([x, y, z, size, tone] each), the same every time. */
export function* plantGroves(i, j) {
  const trees = [], x0 = WORLD.minX + i * GROVE_CELL, z0 = WORLD.minZ + j * GROVE_CELL, n = GROVE_CELL / GROVE_SPACING;
  for (let b = 0; b < n; b++) {
    for (let a = 0; a < n; a++) {
      const gi = Math.floor(x0 / GROVE_SPACING) + a, gj = Math.floor(z0 / GROVE_SPACING) + b;
      const x = (gi + .15 + hash(gi, gj) * .7) * GROVE_SPACING, z = (gj + .15 + hash(gi + 7, gj + 3) * .7) * GROVE_SPACING;
      // The floor's height test needs a height; take the middle of its range first, then the real one.
      if (canopyAt(x, z, 600) < .55) continue;
      const h = groundHeight(x, z);
      if (canopyAt(x, z, h) < .55) continue;
      const slope = 1 - 1 / Math.hypot(1, (groundHeight(x + 16, z) - h) / 16, (groundHeight(x, z + 16) - h) / 16);
      if (canopyAt(x, z, h, slope) < .55 || nearRoad(x, z) || nearFarmstead(x, z) || inFarmedField(x, z, h) || inRiver(x, z) || glacierAt(x, z).ice > 0) continue;
      if (nearAirport(x, z, inProtectedArea) || nearSite(x, z, inProtectedArea) || onLandmark(x, z) || nearChurch(x, z) || inCity(x, z) || onShoreHamlet(x, z) || inAurin(x, z) || inVauclair(x, z) || inPortSerein(x, z) || inAirportTown(x, z) || inVerdance(x, z) || inBellarive(x, z) || inSaintAubry(x, z) || inTowns(x, z)) continue;
      if (VILLAGES.some(([cx, cz, spread]) => Math.abs(x - cx) < spread * .6 && Math.abs(z - cz) < spread * .6)) continue;
      const tree = [x, h - 2, z, .6 + hash(gi + 11, gj + 13) * .8, hash(gi + 17, gj + 19)];
      if (borealAt(x, z) > .5) tree.push(borealBirch(x, z));
      trees.push(tree);
    }
    if (b % 4 === 3) yield;
  }
  return shuffled(trees, i, j);
}
// Orchards (see orchardSpots): the fallow fields within ORCHARD_NEAR of a farm,
// village or hamlet are planted with rows of small fruit trees. Planted per
// GROVE_CELL within ORCHARD_RANGE, simpler beyond ORCHARD_FAR.
export const ORCHARD_RANGE = { high: 3000, medium: 2200, low: 1400 }, ORCHARD_FAR = 1200, ORCHARD_NEAR = 700;
let homesteads = null;
/** True within ORCHARD_NEAR of a farmstead, a village or a hamlet (looked up on a 1 km grid). */
export function nearHomestead(x, z) {
  if (!homesteads) {
    homesteads = new Map();
    const add = (px, pz) => { const key = Math.floor(px / 1000) * 100003 + Math.floor(pz / 1000); if (!homesteads.has(key)) homesteads.set(key, []); homesteads.get(key).push([px, pz]); };
    for (const f of farmsteads()) add(f.x, f.z);
    for (const h of hamlets()) add(h.x, h.z);
    for (const [vx, vz] of VILLAGES) add(vx, vz);
  }
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const [px, pz] of homesteads.get(Math.floor(x / 1000 + dx) * 100003 + Math.floor(z / 1000 + dz)) ?? []) if (Math.hypot(px - x, pz - z) < ORCHARD_NEAR) return true;
  return false;
}
/** One grove cell's orchard trees ([x, y, z, size, tone, broadleaf, scale] each), the same every time. */
export function* plantOrchards(i, j) {
  const trees = [];
  for (const spots of orchardSpots(WORLD.minX + i * GROVE_CELL, WORLD.minZ + j * GROVE_CELL, GROVE_CELL)) {
    // A block's orchards are near a home or not as a whole, near enough: test its first tree.
    if (!spots.length || !nearHomestead(...spots[0])) { yield; continue; }
    for (let n = 0; n < spots.length; n++) {
      if (n % 100 === 99) yield;
      const [x, z] = spots[n];
      if (nearRoad(x, z) || nearFarmstead(x, z) || onLandmark(x, z) || inCity(x, z) || onShoreHamlet(x, z) || inAurin(x, z) || inVauclair(x, z) || inPortSerein(x, z) || inAirportTown(x, z) || inVerdance(x, z) || inBellarive(x, z) || inSaintAubry(x, z) || inTowns(x, z) || nearAirport(x, z, inProtectedArea) || nearSite(x, z, inProtectedArea) || inRiver(x, z)) continue;
      const h = groundHeight(x, z);
      if (h < 24 || farmable(0, h) <= .5) continue;
      if (farmable(1 - 1 / Math.hypot(1, (groundHeight(x + 16, z) - h) / 16, (groundHeight(x, z + 16) - h) / 16), h) <= .5) continue;
      const k = q => hash(Math.floor(x * 4) + q, Math.floor(z * 4) + q * 3);
      trees.push([x, h - 1.5, z, 0, k(1), true, .36 + k(2) * .1]);
    }
    yield;
  }
  return shuffled(trees, i, j);
}
/** All of one grove cell's orchard trees at once. */
export function orchardTrees(i, j) {
  const planting = plantOrchards(i, j);
  let step;
  while (!(step = planting.next()).done);
  return step.value;
}

/** All of one grove cell's trees at once. */
export function groveTrees(i, j) {
  const planting = plantGroves(i, j);
  let step;
  while (!(step = planting.next()).done);
  return step.value;
}

/** All of one hedge cell's trees at once. */
export function hedgerowTrees(i, j) {
  const planting = plantHedgerows(i, j);
  let step;
  while (!(step = planting.next()).done);
  return step.value;
}

// Road clearance for the treelines and farmsteads: every ROAD_CELL-metre cell a
// road passes through (and its neighbours), marked the first time it is asked.
const ROAD_CELL = 20;
let roadCells = null;
const roadCell = (x, z) => Math.floor(x / ROAD_CELL) * 100003 + Math.floor(z / ROAD_CELL);
// The railway counts as a road here, so farmsteads, hedgerows and groves keep off its track too.
/** Whether (x, z) is in the Vérane or on its banks, or on one of Argent 2000's pistes or lift lines: where no tree stands. */
export const inRiver = (x, z) => (nearRiver(x, z) && (Math.abs(x - riverX(z)) < riverHalf(z) + 8 || groundHeight(x, z) < WATER_LEVEL)) || onPiste(x, z);
export const nearRoad = (x, z) => (roadCells ??= markRoads([...builtRoads().roads, ...RAIL_ROUTES.map(r => r.samples.map(p => [p.x, p.z]))])).has(roadCell(x, z));
// The roads are laid out once: their bridges from the full centrelines, then each stopped at the water.
let roadCache = null;
function builtRoads() {
  if (roadCache) return roadCache;
  const roads = roadLines(), bridges = roadBridges(roads);
  return roadCache = { roads: dryRoads(roads), bridges };
}
/**
 * The roads as the chart draws them: `roads`, runs of [x, z] centreline points
 * that the ribbon draws unbroken (split where it stops at water, an airfield or
 * a gap), each with its bounding box; and `bridges`, each bridge's path, bank to bank.
 */
export function chartRoads() {
  const { roads, bridges } = builtRoads(), wet = new Set(bridges.flatMap(b => b.path.slice(1, -1))), runs = [];
  const box = points => { const xs = points.map(p => p[0]), zs = points.map(p => p[1]); return { points, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }; };
  for (const line of roads) {
    let run = [];
    const end = () => { if (run.length > 1) for (let k = 0; k < run.length - 1; k += 48) runs.push(box(run.slice(k, k + 49))); run = []; };
    for (let i = 0; i < line.length; i++) {
      const p = line[i], [x, z] = p, open = !wet.has(p) && !nearAirport(x, z, onAirfield) && !nearSite(x, z, onAirfield);
      if (!open) { end(); continue; }
      if (run.length && Math.hypot(x - run.at(-1)[0], z - run.at(-1)[1]) >= 400) end();
      run.push(p);
    }
    end();
  }
  return { roads: runs, bridges: bridges.map(b => box(b.path)) };
}
// On a road's carriageway (within about 12 m of its centreline), for buildings that may stand beside one.
let roadCellsFine = null;
export function onRoad(x, z) {
  if (!roadCellsFine) {
    roadCellsFine = new Set();
    for (const line of builtRoads().roads) for (let k = 0; k < line.length - 1; k++) {
      const [ax, az] = line[k], [bx, bz] = line[k + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4);
      if (n > 100) continue;
      for (let t = 0; t <= n; t++) roadCellsFine.add(Math.floor((ax + (bx - ax) * t / n) / 8) * 100003 + Math.floor((az + (bz - az) * t / n) / 8));
    }
  }
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (roadCellsFine.has(Math.floor(x / 8 + dx) * 100003 + Math.floor(z / 8 + dz))) return true;
  return false;
}
function markRoads(lines) {
  const cells = new Set();
  for (const line of lines) for (let k = 0; k < line.length - 1; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 16);
    if (n > 30) continue;
    for (let t = 0; t <= n; t++) {
      const x = ax + (bx - ax) * t / n, z = az + (bz - az) * t / n;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) cells.add(roadCell(x + dx * ROAD_CELL, z + dz * ROAD_CELL));
    }
  }
  return cells;
}

// Farmsteads (see farmsteadSites): a farmhouse and a barn squared to the fields,
// many with a silo or a shed, on flat dry farmland away from roads, airfields,
// landmarks and villages. Worked out once, the first time they are asked for.
const FARM_PARTS = {
  house: { u: 0, v: 0, d: 17, w: 11, wall: 8 },
  barn: { u: 33, v: 3, d: 34, w: 18, wall: 10 },
  shed: { u: -19, v: 16, d: 16, w: 10, wall: 6 },
  silo: { u: 13, v: 19, d: 8, w: 8, wall: 20 },
};
let farmList = null, farmCells = null;
/** The farmsteads: { x, z, angle, seed, parts: [{ kind, x, z, w, d, base, top }] } each. */
export function farmsteads() {
  if (farmList) return farmList;
  farmList = [];
  for (const { x, z, angle, seed } of farmsteadSites(WORLD.minX, WORLD.minZ, WORLD.maxX, WORLD.maxZ)) {
    if (VILLAGES.some(([cx, cz, spread]) => Math.hypot(x - cx, z - cz) < spread * .7 + 80)) continue;
    if (nearAirport(x, z, inProtectedArea) || nearSite(x, z, inProtectedArea) || onLandmark(x, z) || nearChurch(x, z) || nearRoad(x, z) || inCity(x, z) || onShoreHamlet(x, z) || inAurin(x, z) || inVauclair(x, z) || inPortSerein(x, z) || inAirportTown(x, z) || inVerdance(x, z) || inBellarive(x, z) || inSaintAubry(x, z) || inTowns(x, z)) continue;
    const h = groundHeight(x, z);
    if (h < 26 || farmable(0, h) < .9) continue;
    const gx = (groundHeight(x + 24, z) - h) / 24, gz = (groundHeight(x, z + 24) - h) / 24;
    if (farmable(1 - 1 / Math.hypot(1, gx, gz), h) < .9) continue;
    // Flat farmland: under each building the ground follows the yard's slope from its own centre, with a little to spare.
    const ux = Math.cos(angle), uz = Math.sin(angle), flip = seed < .5 ? 1 : -1;
    const kinds = ['house', 'barn', ...(seed % .5 < .2 ? ['silo'] : []), ...(seed % .25 > .1 ? ['shed'] : [])];
    const parts = kinds.map(kind => {
      const { u, v, d, w, wall } = FARM_PARTS[kind], vv = v * flip;
      const px = x + ux * u - uz * vv, pz = z + uz * u + ux * vv;
      const g = groundHeight(px, pz), corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => g + (gx * (ux * d * a - uz * w * b) + gz * (uz * d * a + ux * w * b)) / 2);
      return { kind, x: px, z: pz, w, d, base: Math.min(...corners) - 1.5, top: g + wall };
    });
    if (parts.some(p => nearRoad(p.x, p.z) || p.base < WATER_LEVEL)) continue;
    farmList.push({ x, z, angle, seed, parts });
  }
  return farmList;
}
// Hamlets: every few kilometres along the roads, a cluster of houses either
// side, set back from the verge and squared to the road, on flat dry ground
// away from airfields, villages, landmarks, farmyards and bridges.
export const HAMLET = Object.freeze({ every: [2500, 3500], houses: [6, 9], reach: 160, setback: [15, 14] });
let hamletList = null;
/** The hamlets: { x, z, houses: [{ x, z, w, d, base, top, angle, look }] } each, the same on every call. */
export function hamlets() {
  if (hamletList) return hamletList;
  hamletList = [];
  const { roads, bridges } = builtRoads(), wet = new Set(bridges.flatMap(b => b.path));
  roads.forEach((line, r) => {
    let next = HAMLET.every[0] * hash(r, 41), travelled = 0, n = 0;
    for (let i = 1; i < line.length - 1; i++) {
      const [x, z] = line[i], [px, pz] = line[i - 1];
      const step = Math.hypot(x - px, z - pz);
      if (step > 400) continue;
      travelled += step;
      if (travelled < next) continue;
      const k = q => hash(r * 131 + n * 7 + q, i * 3 + q * 17);
      next = travelled + HAMLET.every[0] + k(1) * HAMLET.every[1]; n++;
      if (wet.has(line[i]) || wet.has(line[i + 1]) || VILLAGES.some(([cx, cz, spread]) => Math.hypot(x - cx, z - cz) < spread * .7 + 300)) continue;
      if (nearAirport(x, z, inProtectedArea) || nearSite(x, z, inProtectedArea) || onLandmark(x, z) || nearChurch(x, z) || inCity(x, z) || onShoreHamlet(x, z) || inAurin(x, z) || inVauclair(x, z) || inPortSerein(x, z) || inAirportTown(x, z) || inVerdance(x, z) || inBellarive(x, z) || inSaintAubry(x, z) || inTowns(x, z)) continue;
      const h = groundHeight(x, z);
      if (h < 26 || h > 1300) continue;
      // Gentle ground only: houses take its slope from here, each from its own centre.
      const gx = (groundHeight(x + 30, z) - h) / 30, gz = (groundHeight(x, z + 30) - h) / 30;
      if (Math.hypot(gx, gz) > .18) continue;
      // The road's direction here, and the house rows either side of it.
      const [nx, nz] = line[i + 1], length = Math.hypot(nx - px, nz - pz) || 1, ux = (nx - px) / length, uz = (nz - pz) / length, angle = Math.atan2(uz, ux);
      const count = HAMLET.houses[0] + Math.floor(k(2) * (HAMLET.houses[1] + 1)), houses = [];
      for (let m = 0; m < count; m++) {
        const q = c => k(10 + m * 5 + c), side = q(0) < .5 ? -1 : 1, along = (q(1) - .5) * 2 * HAMLET.reach, back = HAMLET.setback[0] + q(2) * HAMLET.setback[1];
        const w = 9 + q(3) * 5, d = 11 + q(4) * 7, off = back + w / 2;
        const hx = x + ux * along - uz * off * side, hz = z + uz * along + ux * off * side;
        // Clear of its neighbours, then on dry ground; walls reach below its lowest corner.
        if (houses.some(o => Math.hypot(o.x - hx, o.z - hz) < (Math.max(o.w, o.d) + Math.max(w, d)) / 2 + 3)) continue;
        const g = groundHeight(hx, hz), corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => g + (gx * (ux * d * a - uz * w * b) + gz * (uz * d * a + ux * w * b)) / 2);
        if (Math.abs(g - h) > 25 || Math.min(...corners) < WATER_LEVEL + 3) continue;
        if (nearAirport(hx, hz, onAirfield) || nearSite(hx, hz, onAirfield) || onLandmark(hx, hz)) continue;
        houses.push({ x: hx, z: hz, w, d, base: Math.min(...corners) - 1.5, top: g + 6 + q(3) * 3.5, angle: angle + (q(4) - .5) * .12, look: q(1) });
      }
      if (houses.length >= 4) hamletList.push({ x, z, houses });
    }
  });
  // A farmstead's buildings take precedence over a hamlet's house (looked up on a 100 m grid).
  const grid = new Map(), cell = (x, z) => Math.floor(x / 100) * 100003 + Math.floor(z / 100);
  for (const f of farmsteads()) for (const p of f.parts) { const key = cell(p.x, p.z); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(p); }
  const clear = o => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const p of grid.get(cell(o.x + dx * 100, o.z + dz * 100)) ?? []) if (Math.hypot(p.x - o.x, p.z - o.z) <= 45) return false; return true; };
  for (const hamlet of hamletList) hamlet.houses = hamlet.houses.filter(clear);
  return hamletList;
}
function buildHamlets(scene) {
  // Each house fronts the road: its ridge runs along the house, across the road (house-kit.js draws the kit by region).
  const houses = hamlets().flatMap(h => h.houses).map(o => ({ x: o.x, z: o.z, base: o.base, top: o.top, w: o.d, d: o.w, rot: -o.angle, kind: 'house', look: o.look }));
  scene.add(buildHouses('hamlets', houses, houseMaterials()));
}

/** True within a few metres of a farmstead's or a hamlet's buildings, where no tree stands. */
export function nearFarmstead(x, z) {
  if (!farmCells) {
    farmCells = new Set();
    for (const farm of [...farmsteads(), ...hamlets().map(h => ({ parts: h.houses }))]) for (const p of farm.parts) {
      const reach = Math.max(p.w, p.d) / 2 + 8;
      for (let dz = -reach; dz <= reach; dz += ROAD_CELL / 2) for (let dx = -reach; dx <= reach; dx += ROAD_CELL / 2) farmCells.add(roadCell(p.x + dx, p.z + dz));
    }
  }
  return farmCells.has(roadCell(x, z));
}
function buildFarmsteads(scene) {
  const farms = farmsteads(), parts = farms.flatMap(f => f.parts.map(p => ({ ...p, farm: f })));
  const buildings = parts.filter(p => p.kind !== 'silo'), silos = parts.filter(p => p.kind === 'silo');
  const silo = mergeGeometries([new THREE.CylinderGeometry(1, 1, .93, 10, 1, true).translate(0, .465, 0),
    new THREE.SphereGeometry(1, 10, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .07, 1).translate(0, .93, 0)].map(g => g.deleteAttribute('uv')));
  const material = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 });
  const towers = new THREE.InstancedMesh(silo, material(), Math.max(1, silos.length));
  towers.count = silos.length;
  const dummy = new THREE.Object3D(), wall = new THREE.Color();
  // The house and barns squared to the fields, each in its region's kit: a chalet or a stone or rendered farmhouse, timber barns, clad sheds.
  scene.add(buildHouses('farmsteads', buildings.map(p => ({ x: p.x, z: p.z, base: p.base, top: p.top, w: p.w, d: p.d, rot: Math.PI / 2 - p.farm.angle, kind: p.kind, look: hash(Math.floor(p.farm.x) + 6, Math.floor(p.farm.z) + 42) })), houseMaterials()));
  silos.forEach((p, i) => {
    dummy.rotation.set(0, 0, 0); dummy.position.set(p.x, p.base, p.z); dummy.scale.set(p.w / 2, p.top - p.base, p.w / 2); dummy.updateMatrix();
    towers.setMatrixAt(i, dummy.matrix); towers.setColorAt(i, wall.setHSL(.55, .04, .7 + hash(Math.floor(p.x), Math.floor(p.z)) * .1));
  });
  towers.computeBoundingSphere(); towers.name = 'farmsteads'; scene.add(towers);
}

function cloudTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  const c = canvas.getContext('2d');
  for (let i = 0; i < 58; i++) {
    const x = 180 + random() * 660, y = 200 + (random() - .5) * 135, r = 65 + random() * 96;
    const gradient = c.createRadialGradient(x - r * .20, y - r * .35, r * .04, x, y, r);
    gradient.addColorStop(0, 'rgba(255,255,255,.38)'); gradient.addColorStop(.40, 'rgba(248,251,255,.25)'); gradient.addColorStop(.75, 'rgba(225,237,247,.09)'); gradient.addColorStop(1, 'rgba(221,232,245,0)');
    c.fillStyle = gradient; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

// Two more kinds of cloud, drawn from their own sequence so nothing else in the
// world moves: towering cumulus (a broad base with a column of puffs rising
// from it) and flat stratus (long, thin overlapping sheets). Every kind keeps
// its puffs in the same part of the texture as the original cumulus, centred
// across and a little above the middle, so the cloud lighting reads them alike.
function cloudSheet(draw) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  let seed = 90127;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  const c = canvas.getContext('2d');
  const puff = (x, y, r, a, flat = 1) => {
    c.save(); c.translate(x, y); c.scale(1, flat);
    const gradient = c.createRadialGradient(-r * .2, -r * .35, r * .04, 0, 0, r);
    gradient.addColorStop(0, `rgba(255,255,255,${a})`); gradient.addColorStop(.4, `rgba(248,251,255,${a * .66})`); gradient.addColorStop(.75, `rgba(225,237,247,${a * .24})`); gradient.addColorStop(1, 'rgba(221,232,245,0)');
    c.fillStyle = gradient; c.fillRect(-r, -r, r * 2, r * 2); c.restore();
  };
  draw(puff, next);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
const toweringTexture = () => cloudSheet((puff, next) => {
  // A flat-bottomed base, then rising, narrowing tiers up to a rounded top.
  for (let i = 0; i < 30; i++) puff(240 + next() * 540, 400 + (next() - .5) * 40, 60 + next() * 60, .36, .8);
  for (let tier = 1; tier <= 6; tier++) {
    const y = 400 - tier * 52, half = 230 - tier * 24;
    for (let i = 0; i < 9; i++) puff(512 + (next() - .5) * 2 * half, y + (next() - .5) * 40, 55 + next() * 55, .34);
  }
});
const stratusTexture = () => cloudSheet((puff, next) => {
  for (let i = 0; i < 80; i++) puff(110 + next() * 804, 230 + (next() - .5) * 130, 70 + next() * 110, .2, .38);
});

/** Sprite height over width for each kind of cloud. */
export const CLOUD_SHAPES = Object.freeze({ cumulus: .4, towering: .62, stratus: .2 });
/** Share of towering and stratus clouds by weather: clear days build towers, overcast spreads sheets. */
export const CLOUD_MIX = Object.freeze({
  clear: Object.freeze({ towering: .22, stratus: .1 }),
  golden: Object.freeze({ towering: .15, stratus: .25 }),
  overcast: Object.freeze({ towering: .06, stratus: .55 }),
});
/** The kind of cloud `index` (0–109) is in `weather`: the same every time, and a cloud changes kind only with the weather. */
export function cloudKind(index, weather = 'clear') {
  const mix = CLOUD_MIX[weather] ?? CLOUD_MIX.clear, h = ((Math.imul(index + 1, 2654435761) >>> 0) % 10007) / 10007;
  return h < mix.towering ? 'towering' : h >= 1 - mix.stratus ? 'stratus' : 'cumulus';
}

// The original 46 clouds over the valley, 24 over the first regions, then a
// sparser field over the outer regions. Counts per quality: [valley, regions, outer].
const CLOUDS = 110, CLOUD_COUNT = { low: [22, 8, 10], medium: [34, 14, 20], high: [46, 24, 40] };
// Clouds further than this from the camera are left undrawn: past the far plane
// and the haze they show nothing, and the draw calls stay bounded.
const CLOUD_RANGE = 48000;
function buildClouds(scene) {
  const texture = cloudTexture(), clouds = [];
  clouds.textures = { cumulus: texture, towering: toweringTexture(), stratus: stratusTexture() };
  for (let i = 0; i < CLOUDS; i++) {
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: .86, depthWrite: false, fog: true, color: 0xffffff });
    const sprite = new THREE.Sprite(mat);
    let x, z, y, size, tier;
    if (i < 46) { x = (random() - .5) * 37000; z = (random() - .5) * 43000; y = 2850 + random() * 950; size = 3000 + random() * 2700; tier = 0; }
    else if (i < 70) { do { x = (regionRandom() - .5) * CORE.size; z = (regionRandom() - .5) * CORE.size; } while (Math.abs(x) < 18500 && Math.abs(z) < 21500); y = 3000 + regionRandom() * 1100; size = 3200 + regionRandom() * 3000; tier = 1; }
    else { do { x = (outerRandom() - .5) * WORLD.size; z = (outerRandom() - .5) * WORLD.size; } while (Math.abs(x) < CORE.maxX && Math.abs(z) < CORE.maxZ); y = 3100 + outerRandom() * 1300; size = 3400 + outerRandom() * 3400; tier = 2; }
    sprite.position.set(x, y, z); sprite.scale.set(size, size * .40, 1);
    sprite.userData.baseX = x; sprite.userData.size = size; sprite.userData.index = i; sprite.userData.tier = tier; sprite.userData.rank = i - [0, 46, 70][tier];
    scene.add(sprite); clouds.push(sprite);
  }
  return clouds;
}

// Sunlit clouds: the flat sprites take grey bellies, a brighter side towards
// the sun and, when you look towards the sun, a bright lining where they thin.
// Positions on a sprite are its screen axes, so the sun's direction in view
// space says which side faces it. Performance quality keeps them flat.
export const CLOUD_LIGHT = {
  clear: { under: .74, side: .14, rim: .55 },
  golden: { under: .62, side: .22, rim: .85 },
  overcast: { under: .82, side: .04, rim: 0 },
};
function lightClouds(clouds, uniforms) {
  const compile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'uniform vec3 cloudSun;\nvarying vec3 vCloudSun;\n' + shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvCloudSun = normalize((viewMatrix * vec4(cloudSun, 0.)).xyz);');
    shader.fragmentShader = 'uniform vec3 cloudSunColor;\nuniform vec3 cloudLight;\nvarying vec3 vCloudSun;\n' + shader.fragmentShader.replace('outgoingLight = diffuseColor.rgb;', /* glsl */`outgoingLight = diffuseColor.rgb;
      #if defined(CLOUD_LIGHT) && defined(USE_MAP)
        // Across and up the puffs (cloudTexture), about -1 to 1.
        vec2 cloudP = vec2((vMapUv.x - .5) / .32, (vMapUv.y - .6) / .3);
        float sunAcross = length(vCloudSun.xy);
        float toward = sunAcross > 1e-3 ? clamp(dot(cloudP, vCloudSun.xy / sunAcross), -1., 1.) : 0.;
        float belly = mix(cloudLight.x, 1., smoothstep(-1., .7, cloudP.y));
        float behind = smoothstep(.2, .9, -vCloudSun.z);
        float lining = smoothstep(.02, .15, diffuseColor.a) * (1. - smoothstep(.2, .55, diffuseColor.a));
        outgoingLight = outgoingLight * belly * (1. + cloudLight.y * toward * sunAcross) + cloudSunColor * lining * behind * cloudLight.z;
      #endif`);
  };
  for (const cloud of clouds) cloud.material.onBeforeCompile = compile;
}

// Cloud shadows: each drawn cloud darkens the sunlit ground beneath it. The
// clouds' footprints are painted once into a world-sized coverage map (redrawn
// only when the quality changes which clouds are drawn); a lit pixel looks up
// the map where its ray towards the sun crosses the cloud layer, so the shadows
// lie where the sun puts them, long and offset at golden hour. Only direct
// sunlight is dimmed: sky light still fills them. Performance quality skips it.
/** Night light (time-of-day.js): the full moon's light, the sky's fill, their colours and the dusk haze. */
const MOONLIGHT = .42, NIGHT_FILL = .2, NIGHT_GLOW = 1.6;
const LOW_SUN = new THREE.Color(0xff9447), DUSK_FOG = new THREE.Color(0xe0a27c), NIGHT_FOG = new THREE.Color(0x0a1220), NIGHT_HEMI = new THREE.Color(0x3a5582);
/** Above this height (m) the rain shafts are seen from over the cloud bases. */
const RAIN_UNDER_CLOUDS = 2600;
export const CLOUD_SHADOW = { resolution: 1024, layer: 3300, strength: { clear: .62, golden: .5, overcast: .3 } };
const CLOUD_SHADOW_PUFFS = 7;
/** A cloud's soft footprint in map pixels: [x, y, radius, opacity] per puff, the same every time. */
export function cloudShadowPuffs(x, z, size, index, resolution = CLOUD_SHADOW.resolution) {
  let seed = (index + 1) * 2654435761 >>> 0;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const scale = resolution / WORLD.size, cx = (x - WORLD.minX) * scale, cy = (z - WORLD.minZ) * scale, puffs = [];
  for (let k = 0; k < CLOUD_SHADOW_PUFFS; k++) {
    // The sprite's puffs span about 64% of its width; a cloud is a little less deep than wide.
    const r = size * (.13 + next() * .08) * scale;
    puffs.push([cx + (next() - .5) * .42 * size * scale, cy + (next() - .5) * .3 * size * scale, r, .45 + next() * .3]);
  }
  return puffs;
}
function cloudShadowMap() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = CLOUD_SHADOW.resolution;
  const c = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  // Row 0 is the world's minimum z, matching the shader's lookup.
  texture.flipY = false; texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
  function draw(clouds) {
    c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height);
    for (const cloud of clouds) {
      if (!cloud.userData.enabled) continue;
      for (const [x, y, r, a] of cloudShadowPuffs(cloud.userData.baseX, cloud.position.z, cloud.scale.x, cloud.userData.index)) {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(.6, `rgba(255,255,255,${a * .85})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    texture.needsUpdate = true;
  }
  return { texture, draw };
}
const cloudShadowGlsl = /* glsl */`
#ifdef CLOUD_SHADOWS
uniform sampler2D cloudShadowMap;
uniform vec4 cloudShadowFrame;
uniform vec3 cloudShadowSun;
uniform float cloudShadowStrength;
// The weather's cloud deck (volumetric-clouds.js) shades the ground where its cells are, from the same noise.
uniform sampler3D cloudDeckNoise;
uniform vec4 cloudDeck; // middle height, coverage threshold, 1 / scale, 1 when it casts
// The mountains' own shadows (terrain-shadows.js): 1 where the sun is seen, 0 behind a ridge.
uniform sampler2D terrainShadowMap;
uniform vec4 terrainShadowFrame; // world min x, min z, 1 / size, 1 when worked out
float ridgeLight(vec3 p) {
  return terrainShadowFrame.w > 0. ? texture2D(terrainShadowMap, (p.xz - terrainShadowFrame.xy) * terrainShadowFrame.z).r : 1.;
}
// The houses' and trees' shadows (object-shadows.js): a depth view from the sun, four taps for a soft edge.
uniform sampler2D objectShadowMap;
uniform mat4 objectShadowMatrix;
uniform vec4 objectShadowParams; // on, one texel, depth bias, strength
float objectLight(vec3 p) {
  if (objectShadowParams.x < .5) return 1.;
  vec4 s = objectShadowMatrix * vec4(p, 1.);
  vec3 c = s.xyz / s.w;
  vec2 edge = abs(c.xy * 2. - 1.);
  if (max(edge.x, edge.y) >= 1. || c.z >= 1.) return 1.;
  float t = objectShadowParams.y, z = c.z - objectShadowParams.z, lit = 0.;
  lit += step(z, texture2D(objectShadowMap, c.xy + vec2(-.5, -.5) * t).r);
  lit += step(z, texture2D(objectShadowMap, c.xy + vec2(.5, -.5) * t).r);
  lit += step(z, texture2D(objectShadowMap, c.xy + vec2(-.5, .5) * t).r);
  lit += step(z, texture2D(objectShadowMap, c.xy + vec2(.5, .5) * t).r);
  // Fade out towards the map's edge, where its area ends.
  return mix(1., 1. - objectShadowParams.w * (1. - lit * .25), 1. - smoothstep(.85, 1., max(edge.x, edge.y)));
}
// How much of the sky a place sees (terrain-occlusion.js): valleys and gullies get less of its light.
uniform sampler2D terrainOcclusionMap;
uniform vec4 terrainOcclusionFrame; // world min x, min z, 1 / size, 1 when worked out
float skyLight(vec3 p) {
  if (terrainOcclusionFrame.w < .5) return 1.;
  float open = texture2D(terrainOcclusionMap, (p.xz - terrainOcclusionFrame.xy) * terrainOcclusionFrame.z).r;
  return ${TERRAIN_OCCLUSION.floor} + ${(1 - TERRAIN_OCCLUSION.floor).toFixed(3)} * pow(open, ${TERRAIN_OCCLUSION.contrast});
}
float cloudShade(vec3 p) {
  float mountain = (1. - ${TERRAIN_SHADOW.strength} * (1. - ridgeLight(p))) * objectLight(p);
  vec2 c = p.xz + cloudShadowSun.xz / max(cloudShadowSun.y, .1) * (cloudShadowFrame.w - p.y);
  float shade = texture2D(cloudShadowMap, (c - cloudShadowFrame.xy) * cloudShadowFrame.z).r;
  if (cloudDeck.w > 0. && p.y < cloudDeck.x) {
    vec2 d = p.xz + cloudShadowSun.xz / max(cloudShadowSun.y, .1) * (cloudDeck.x - p.y);
    float cover = texture(cloudDeckNoise, vec3(d.x, 0., d.y) * cloudDeck.z + vec3(${DECK_OFFSET.join(', ')})).r;
    shade = max(shade, smoothstep(cloudDeck.y - .02, cloudDeck.y + .14, cover));
  }
  return (1. - cloudShadowStrength * shade) * mountain;
}
#endif
`;
/** Lets a standard material's sunlight be shaded by the clouds; `position` is a fragment world-position expression. */
function shadeByClouds(material, uniforms, position, key = '') {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = cloudShadowGlsl + shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #ifdef CLOUD_SHADOWS
        float cloudLight = cloudShade(${position});
        reflectedLight.directDiffuse *= cloudLight; reflectedLight.directSpecular *= cloudLight;
        // In a mountain's shadow the sky's light is cooler and dimmer too: the sunlit half of the sky is hidden.
        reflectedLight.indirectDiffuse *= mix(vec3(${TERRAIN_SHADOW.shade.join(', ')}), vec3(1.), ridgeLight(${position})) * skyLight(${position});
      #endif`);
  };
  material.customProgramCacheKey = () => key + 'cloud-shadow:' + position;
}
/** Gives a standard material's fragments their world position as vCloudWorld (instanced or not). */
function worldPositionShader(shader) {
  shader.vertexShader = 'varying vec3 vCloudWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec4 cloudWorld = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      cloudWorld = instanceMatrix * cloudWorld;
    #endif
    vCloudWorld = (modelMatrix * cloudWorld).xyz;`);
  shader.fragmentShader = 'varying vec3 vCloudWorld;\n' + shader.fragmentShader;
}

// Every field shares one set of materials, sized and placed in runway-local
// coordinates: x is right of the primary runway's centreline, -z points down it.
function airportMaterials() {
  return {
    // Runways and taxiways, aprons and markings wear real surfaces (pavement.js).
    runway: makePaved(new THREE.MeshStandardMaterial({ color: 0x343b3d, roughness: .94 }), 'asphalt'),
    concrete: makePaved(new THREE.MeshStandardMaterial({ color: 0x8b938d, roughness: .96 }), 'concrete'),
    stripe: makePaved(new THREE.MeshStandardMaterial({ color: 0xe3e4d9, roughness: .9 }), 'paint'),
    wall: new THREE.MeshStandardMaterial({ color: 0xd5c9af, roughness: .85 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x45545a, roughness: .75 }),
    // Terminal, tower and hangar glazing, lit warm from inside at night (airport-night.js).
    glass: litAtNight(new THREE.MeshStandardMaterial({ color: 0x41626d, roughness: .2, metalness: .3 })),
    // Mown strip and gravel stay in the valley's olive and stone, never lawn green.
    grass: new THREE.MeshStandardMaterial({ color: 0x5b6334, roughness: 1 }),
    mown: new THREE.MeshStandardMaterial({ color: 0x6c7440, roughness: 1 }),
    gravel: new THREE.MeshStandardMaterial({ color: 0x777264, roughness: 1 }),
    timber: new THREE.MeshStandardMaterial({ color: 0x6b4e36, roughness: .9 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x9a978c, roughness: .95 }),
    // Coastal beacons, farm barns and the snow on the altiport's roofs.
    beacon: new THREE.MeshStandardMaterial({ color: 0xb0412e, roughness: .8 }),
    barn: new THREE.MeshStandardMaterial({ color: 0x7c3b2c, roughness: .9 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xe8ecee, roughness: .9 }),
    // The glacier strip: the piste machine's compacted passes, and the orange of its marker flags.
    groomed: new THREE.MeshStandardMaterial({ color: 0xaebdc8, roughness: .7 }),
    flag: new THREE.MeshStandardMaterial({ color: 0xf06a1c, roughness: .8 }),
    light: new THREE.MeshBasicMaterial({ color: 0xffe1a7 }),
  };
}

/**
 * A vaulted hangar roof: half a cylinder lying along z, `w` wide across x and `d`
 * long, rising `rise` above its springing line (y = 0).
 */
export function vaultGeometry(w, d, rise = w / 2 * .3, segments = 14) {
  return new THREE.CylinderGeometry(w / 2, w / 2, d, segments, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).scale(1, rise / (w / 2), 1);
}

// Batch a field's static parts by material: paint marks and runway lights cost
// one draw each instead of a draw for every small stripe and lamp. Asphalt and paint
// lying on one of `runways` ({ x, z, length, width } in the group's frame) carry its
// frame in their uv, for the rubber in its touchdown zones (pavement.js).
function batchStatic(group, runways = []) {
  const batches = new Map();
  for (const child of [...group.children]) {
    if (!child.isMesh) continue;
    child.updateMatrix();
    if (!batches.has(child.material)) batches.set(child.material, []);
    const geometry = child.geometry.clone().applyMatrix4(child.matrix);
    // (Not the painted numbers: their uv maps their texture.)
    if (['asphalt', 'paint'].includes(child.material.userData?.paved) && !child.material.map) runways.some(r => runwayUv(geometry, r));
    batches.get(child.material).push(geometry);
    group.remove(child); child.geometry.dispose();
  }
  for (const [material, geometries] of batches) {
    const combined = mergeGeometries(geometries);
    geometries.forEach(geometry => geometry.dispose());
    group.add(new THREE.Mesh(combined, material));
  }
}

/**
 * Points a sock downwind and extends it with the wind's strength, from one shared sample (src/wind.js): hanging in calm
 * air, straight out from 15 kt, with a flutter that grows with the wind and runs on the wind's own (pausable) clock.
 * The yaw is a world yaw, so the airport group's own rotation is undone. Transforms only: nothing is rebuilt.
 */
function updateWindsock(sock, wind, i) {
  const yaw = windsockYaw(wind);
  if (yaw !== null) sock.rotation.y = yaw - sock.parent.rotation.y;
  const strength = Math.min(1, wind.speed / WINDSOCK.fullSpeed);
  sock.rotation.z = windsockDroop(wind.speed) + Math.sin(wind.time * 2.7 + i * 1.3) * .035 * strength;
}

// A fully procedural windsock, readable during a low approach.
function windsock(group, x, z, materials) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, 13, 6), materials.stripe); pole.position.set(x, 6.5, z); group.add(pole);
  // The tail streams along the sock's local +x; updateWindsock turns and droops it with the wind.
  const sock = new THREE.Group(); sock.position.set(x, 13, z); sock.rotation.z = WINDSOCK.hang; group.add(sock);
  for (let i = 0; i < 5; i++) {
    const part = new THREE.Mesh(new THREE.CylinderGeometry(.9 - i * .1, .8 - i * .1, 1.15, 10, 1, true), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf4eee3 : 0xed6d40, side: THREE.DoubleSide }));
    part.rotation.z = Math.PI / 2; part.position.x = i * 1.15; sock.add(part);
  }
  return sock;
}

// Painted identifiers are generated locally and do not need a font asset.
function numberMaterial(text) {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const context = canvas.getContext('2d'); context.fillStyle = '#f2f2df'; context.font = 'bold 90px Arial'; context.textAlign = 'center'; context.fillText(text, 64, 100);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // Lit paint like the other markings (it glowed unlit at night and under the landing light), worn the same way.
  return makePaved(new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: .9 }), 'paint');
}

function alpineField(scene, materials, later = null) {
  const group = new THREE.Group(); group.position.set(airportX, airportY + .7, airportZ); scene.add(group);
  function box(w, h, d, x, y, z, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); group.add(m); return m; }
  box(AIRFIELD.runwayWidth, .45, AIRFIELD.runwayLength, 0, 0, 0, materials.runway);
  box(125, .30, 275, 110, 0, -220, materials.concrete);
  box(90, .30, 15, 65, 0, -115, materials.runway);
  box(90, .30, 15, 65, 0, -330, materials.runway);
  for (let z = -475; z <= 475; z += 65) box(1.25, .1, 31, 0, .36, z, materials.stripe);
  for (const x of [-23, 23]) box(.8, .1, 1075, x, .36, 0, materials.stripe);
  for (const end of [-1, 1]) for (const x of [-18, -12, -6, 6, 12, 18]) box(3.1, .1, 42, x, .37, end * 502, materials.stripe);
  const edges = [];
  for (let z = -525; z < 550; z += 55) for (const x of [-28, 28]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(.7, 5, 4), materials.light); light.position.set(x, .9, z); group.add(light);
    edges.push(x, .9, z);
  }
  for (let i = 0; i < 3; i++) {
    box(48, 16, 43, 142, 8, -310 + i * 58, materials.wall);
    const roof = new THREE.Mesh(vaultGeometry(50, 45, 7.5, 16), materials.roof); roof.position.set(142, 16, -310 + i * 58); group.add(roof);
    box(34, 12, .4, 142, 6.5, -288 + i * 58, materials.roof);
  }
  box(30, 13, 54, 110, 6.5, -65, materials.wall);
  box(32, 1.3, 56, 110, 13.5, -65, materials.roof);
  box(9, 24, 9, 145, 12, -65, materials.wall);
  box(14, 6, 14, 145, 25, -65, materials.glass);
  box(16, 1.2, 16, 145, 28.6, -65, materials.roof);
  const sock = windsock(group, -60, 335, materials);
  const number = new THREE.Mesh(new THREE.PlaneGeometry(18, 22), numberMaterial('36')); number.rotation.x = -Math.PI / 2; number.position.set(0, .6, 435); group.add(number);
  // Its parked aircraft wait behind the main menu with the other fields, when there is a `later`.
  const dressing = dressField(group, ALPINE_FIELD, materials, later);
  // The runway's halos, with the dressing's taxiway, beacon and floodlight ones: one points draw.
  group.add(runwayGlow({ edges, half: AIRFIELD.runwayLength / 2, width: AIRFIELD.runwayWidth, length: AIRFIELD.runwayLength }, materials.glow, localGround(group), dressing.lights));
  batchStatic(group, [{ x: 0, z: 0, length: AIRFIELD.runwayLength, width: AIRFIELD.runwayWidth }]);
  if (dressing.parts.length) group.add(...dressing.parts);
  return circuitTraffic(withGroup({ ...ALPINE_FIELD, position: new THREE.Vector3(airportX, airportY, airportZ), windsock: sock }, group), dressing.update);
}

/** Height in an airport group's local frame of the ground (or lake) under its local (x, z): approach lights stand on it. */
function localGround(group) {
  const point = new THREE.Vector3();
  group.updateMatrixWorld(true);
  return (x, z) => { point.set(x, 0, z).applyMatrix4(group.matrixWorld); return surfaceHeight(point.x, point.z) - group.position.y; };
}

// Threshold bars by runway width, as painted on real runways.
const THRESHOLD_BARS = [[45, 12], [30, 8], [23, 6], [0, 4]];

/** One of the network's fields: runway, markings, apron, windsock and a few buildings in its own character. */
function networkField(scene, airport, materials) {
  const { runwayLength: L, runwayWidth: W, surface, kind } = airport, half = L / 2;
  const group = new THREE.Group(); group.position.set(airport.x, airport.elevation + .7, airport.z); group.rotation.y = -airport.heading; scene.add(group);
  if (airport.parallel) return hubField(group, airport, materials);
  // Runway-local placement: `along` from the primary threshold, `cross` to its right.
  const at = along => half - along;
  function box(w, h, d, x, y, z, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); group.add(m); return m; }
  // A gabled roof: a triangular prism along local z, its ridge `rise` above the eaves.
  function gable(w, rise, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, d, 3).rotateX(-Math.PI / 2).translate(0, .5, 0), mat);
    m.scale.set(w / Math.sqrt(3), rise / 1.5, 1); m.position.set(x, y, z); group.add(m); return m;
  }
  function arch(w, d, x, y, z) {
    const roof = new THREE.Mesh(vaultGeometry(w, d), materials.roof); roof.position.set(x, y, z); group.add(roof);
  }
  const paved = surface === 'asphalt', glacier = kind === 'glacier';
  box(W, .45, L, 0, 0, 0, paved ? materials.runway : glacier ? materials.groomed ?? materials.snow : materials.grass);
  // Apron and its taxiway, toward the buildings' side.
  const apron = airport.apron, side = Math.sign(apron.cross[0] + apron.cross[1]), mid = (apron.along[0] + apron.along[1]) / 2;
  const near = side > 0 ? apron.cross[0] : apron.cross[1], far = side > 0 ? apron.cross[1] : apron.cross[0];
  const apronDepth = Math.abs(far - near), apronLength = apron.along[1] - apron.along[0];
  const large = kind === 'regional' || kind === 'international' || kind === 'commercial';
  const deck = glacier ? materials.snow : large || kind === 'lakeside' || kind === 'coastal' || kind === 'island' ? materials.concrete : materials.gravel;
  box(apronDepth, .3, apronLength, (near + far) / 2, 0, at(mid), deck);
  const taxi = Math.abs(near) - W / 2;
  const taxiways = kind === 'international' || kind === 'commercial' ? [apron.along[0] + 60, mid, apron.along[1] - 60] : kind === 'regional' ? [apron.along[0] + 60, apron.along[1] - 60] : [mid];
  for (const t of taxiways) box(taxi + 2, .3, large ? 23 : 15, side * (W / 2 + taxi / 2), 0, at(t), paved ? materials.runway : glacier ? materials.groomed ?? materials.snow : materials.gravel);
  if (paved) {
    // Designators, threshold bars, centreline and edge lines, read from each approach.
    const bars = THRESHOLD_BARS.find(([width]) => W >= width)[1], pitch = (W - 6) / bars;
    for (const [end, text] of [[0, airport.runway], [L, airport.reciprocal]]) {
      const inward = end ? -1 : 1, z = along => at(end + inward * along);
      for (let i = 0; i < bars; i++) { const x = -W / 2 + 3 + pitch * (i + .5); if (Math.abs(x) > 1.5) box(Math.min(1.8, pitch * .6), .1, 30, x, .36, z(21), materials.stripe); }
      const number = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(18, W * .5), Math.min(22, W * .62)), numberMaterial(text));
      number.rotation.set(-Math.PI / 2, 0, end ? Math.PI : 0); number.position.set(0, .6, z(56 + Math.min(11, W * .31))); group.add(number);
      // Aiming point, and touchdown zone pairs on the long runway.
      if (L >= 1200) for (const x of [-1, 1]) box(W >= 45 ? 9 : 5, .1, 45, x * W * (W >= 45 ? .26 : .25), .37, z(L >= 2400 ? 400 : 300), materials.stripe);
      if (L >= 2400) for (const d of [150, 550, 700]) for (const x of [-1, 1]) for (const k of [-1, 1]) box(1.8, .1, 22, x * (W * .26 + k * 2.4), .37, z(d), materials.stripe);
    }
    for (let d = 90; d < L - 90; d += 50) box(W >= 30 ? .9 : .6, .1, 30, 0, .36, at(d), materials.stripe);
    for (const x of [-1, 1]) box(.8, .1, L - 6, x * (W / 2 - 1.2), .36, 0, materials.stripe);
  } else if (glacier) {
    // Groomed snow: the piste machine's passes in lanes down the strip, orange flags on poles along both edges
    // and in rows across each threshold, and orange boards marking the corners.
    const flag = materials.flag ?? materials.beacon;
    for (let x = -W / 2 + 2.5, k = 0; x <= W / 2 - 2.5; x += 5, k++) if (k % 2) box(4.6, .08, L - 8, x, .24, 0, materials.snow);
    const flagAt = (x, z) => { box(.12, 2.6, .12, x, 1.3, z, materials.timber); box(.06, .9, 1.4, x, 2.1, z + .7, flag); };
    for (let d = 0; d <= L; d += 60) for (const x of [-1, 1]) flagAt(x * (W / 2 + 3), at(d));
    // Dyed panels down both edges, read from a long final, and a bar across each threshold.
    for (let d = 30; d < L; d += 150) for (const x of [-1, 1]) box(2.2, .12, 9, x * (W / 2 - 1.5), .3, at(d), flag);
    for (const end of [0, L]) {
      for (let x = -W / 2 + 4; x <= W / 2 - 4; x += 8) flagAt(x, at(end) + (end ? -2 : 2));
      box(W - 4, .12, 3, 0, .3, at(end + (end ? -8 : 8)), flag);
      for (const x of [-1, 1]) box(5, .5, 1.2, x * (W / 2 + 3), .4, at(end), flag);
    }
  } else {
    // Grass strip: mown lanes, white boards along the edges and across each threshold.
    for (const x of [-W / 3, W / 3]) box(W / 3, .1, L - 4, x, .2, 0, materials.mown);
    for (let d = 0; d <= L; d += 75) for (const x of [-1, 1]) box(2.6, .7, .9, x * (W / 2 + 1.5), .4, at(d), materials.stripe);
    for (const end of [0, L]) for (let x = -W / 2 + 3; x <= W / 2 - 3; x += 6) box(3, .5, 1.1, x, .4, at(end), materials.stripe);
  }
  const edges = airport.lit ? [] : null;
  if (airport.lit) {
    for (let d = 0; d <= L; d += 60) for (const x of [-1, 1]) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(.6, 5, 4), materials.light); light.position.set(x * (W / 2 + 2.5), .9, at(d)); group.add(light);
      edges.push(x * (W / 2 + 2.5), .9, at(d));
    }
  }
  // Buildings stand along the apron's far edge, facing the runway.
  const row = far - side * 22, along = t => at(apron.along[0] + apronLength * t);
  if (kind === 'regional') {
    box(28, 11, 150, row, 5.5, along(.42), materials.wall);
    box(1, 5, 140, row - side * 14.2, 6.5, along(.42), materials.glass);
    box(30, 1.2, 152, row, 11.6, along(.42), materials.roof);
    box(10, 30, 10, row, 15, along(.12), materials.concrete);
    box(15, 6, 15, row, 33, along(.12), materials.glass);
    box(17, 1.2, 17, row, 36.6, along(.12), materials.roof);
    for (const t of [.74, .9]) { box(42, 15, 54, row, 7.5, along(t), materials.wall); arch(44, 56, row, 15, along(t)); box(.4, 11, 40, row - side * 21.2, 6, along(t), materials.roof); }
  } else if (kind === 'grass') {
    box(12, 4.5, 16, row, 2.25, along(.3), materials.timber); gable(13.5, 4, 17, row, 4.5, along(.3), materials.roof);
    box(20, 6, 24, row, 3, along(.72), materials.timber); gable(22, 5, 25, row, 6, along(.72), materials.roof);
    box(.4, 5, 18, row - side * 10.2, 2.6, along(.72), materials.roof);
  } else if (kind === 'lakeside') {
    box(18, 7, 46, row, 3.5, along(.3), materials.wall);
    box(.6, 3.5, 40, row - side * 9.1, 4, along(.3), materials.glass);
    box(20, 1, 48, row, 7.5, along(.3), materials.roof);
    box(7, 18, 7, row + side * 4, 9, along(.08), materials.wall); box(10, 4.5, 10, row + side * 4, 20.2, along(.08), materials.glass); box(11, 1, 11, row + side * 4, 23, along(.08), materials.roof);
    box(32, 11, 36, row, 5.5, along(.78), materials.wall); arch(34, 38, row, 11, along(.78)); box(.4, 8, 28, row - side * 16.2, 4.5, along(.78), materials.roof);
  } else if (kind === 'international') {
    // A long glazed terminal with two piers, a tall tower, cargo sheds and three arched hangars.
    box(34, 14, 300, row, 7, along(.4), materials.wall);
    box(1, 7, 290, row - side * 17.2, 8, along(.4), materials.glass);
    box(36, 1.4, 302, row, 14.7, along(.4), materials.roof);
    for (const t of [.3, .5]) { box(70, 6, 14, row - side * 52, 3, along(t), materials.wall); box(70, .8, 15, row - side * 52, 6.4, along(t), materials.roof); }
    box(12, 44, 12, row, 22, along(.1), materials.concrete);
    box(18, 7, 18, row, 47.5, along(.1), materials.glass);
    box(20, 1.4, 20, row, 51.7, along(.1), materials.roof);
    for (const t of [.6, .66]) box(60, 12, 50, row, 6, along(t), materials.concrete);
    for (const t of [.78, .86, .94]) { box(52, 18, 64, row, 9, along(t), materials.wall); arch(54, 66, row, 18, along(t)); box(.4, 14, 50, row - side * 26.2, 7.5, along(t), materials.roof); }
  } else if (kind === 'commercial') {
    // A low white terminal under a glazed clerestory with four gate piers, a slender
    // tower with a round cab, a cargo hall and two hangars toward the far end.
    box(30, 10, 220, row, 5, along(.38), materials.wall);
    box(1, 6, 210, row - side * 15.2, 5.5, along(.38), materials.glass);
    box(32, 1.2, 224, row, 10.6, along(.38), materials.roof);
    box(12, 4, 200, row + side * 2, 13, along(.38), materials.glass); box(13, .8, 202, row + side * 2, 15.4, along(.38), materials.roof);
    for (const t of [.26, .34, .42, .5]) { box(26, 5, 6, row - side * 28, 4.5, along(t), materials.concrete); box(6, 4, 6, row - side * 41, 4.5, along(t), materials.glass); }
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4, 40, 12), materials.concrete); shaft.position.set(row + side * 10, 20, along(.12)); group.add(shaft);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(8, 6.5, 6, 16), materials.glass); cab.position.set(row + side * 10, 43, along(.12)); group.add(cab);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.6, 1.2, 16), materials.roof); lid.position.set(row + side * 10, 46.6, along(.12)); group.add(lid);
    box(50, 11, 70, row, 5.5, along(.66), materials.concrete); box(52, 1, 72, row, 11.5, along(.66), materials.roof);
    for (const t of [.82, .93]) { box(50, 17, 60, row, 8.5, along(t), materials.wall); arch(52, 62, row, 17, along(t)); box(.4, 13, 46, row - side * 25.2, 7, along(t), materials.roof); }
  } else if (kind === 'coastal') {
    // Whitewashed terminal and tower, a hangar, and a red-and-white beacon mast by the shore end.
    box(20, 8, 70, row, 4, along(.32), materials.wall);
    box(.6, 4, 64, row - side * 10.1, 4.5, along(.32), materials.glass);
    box(22, 1, 72, row, 8.5, along(.32), materials.roof);
    box(8, 20, 8, row + side * 4, 10, along(.06), materials.wall); box(11, 5, 11, row + side * 4, 22.5, along(.06), materials.glass); box(12, 1, 12, row + side * 4, 25.5, along(.06), materials.roof);
    box(36, 12, 42, row, 6, along(.8), materials.wall); arch(38, 44, row, 12, along(.8)); box(.4, 9, 32, row - side * 18.2, 5, along(.8), materials.roof);
    for (let i = 0; i < 6; i++) box(3, 4, 3, side * (W / 2 + 110), 2 + i * 4, at(-120), i % 2 ? materials.wall : materials.beacon);
  } else if (kind === 'island') {
    // Island stone under slate: a granite terminal with a whitewashed upper floor, a squat
    // tower, a slate-roofed hangar and a fuel shed, and a red-and-white mast across the runway by its far end.
    box(16, 4, 52, row, 2, along(.32), materials.stone); box(16, 3, 52, row, 5.5, along(.32), materials.wall);
    box(.6, 2.6, 46, row - side * 8.1, 5.5, along(.32), materials.glass);
    gable(17.5, 4.5, 53, row, 7, along(.32), materials.roof);
    box(7, 12, 7, row + side * 3, 6, along(.08), materials.stone); box(9, 4, 9, row + side * 3, 14, along(.08), materials.glass); box(10, 1, 10, row + side * 3, 16.5, along(.08), materials.roof);
    box(30, 9, 34, row, 4.5, along(.76), materials.wall); gable(32, 6, 35, row, 9, along(.76), materials.roof);
    box(.4, 7, 26, row - side * 15.2, 4, along(.76), materials.roof);
    box(8, 3.5, 6, row, 1.75, along(.95), materials.stone); gable(9, 2.5, 7, row, 3.5, along(.95), materials.roof);
    for (let i = 0; i < 5; i++) box(1.6, 3, 1.6, -side * (W / 2 + 90), 1.5 + i * 3, at(L - 100), i % 2 ? materials.wall : materials.beacon);
  } else if (kind === 'islet') {
    // A fisherman's stone hut under slate, a timber boat shed turned hangar, and a cairn.
    box(9, 3.5, 7, row + side * 3, 1.75, along(.25), materials.stone); gable(10.5, 3.5, 8, row + side * 3, 3.5, along(.25), materials.roof);
    box(14, 5, 18, row, 2.5, along(.7), materials.timber); gable(15.5, 4, 19, row, 5, along(.7), materials.roof);
    box(.4, 4, 13, row - side * 7.2, 2.1, along(.7), materials.stone);
    const cairn = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4, 7), materials.stone); cairn.position.set(-side * (W / 2 + 40), 2, at(L - 60)); group.add(cairn);
  } else if (kind === 'lakeland') {
    // Log cabins in the forest: a red-painted clubhouse with a porch, a timber hangar, a fuel shed and a boathouse-style store.
    box(14, 4, 10, row + side * 3, 2, along(.25), materials.barn); gable(15.5, 4.5, 11, row + side * 3, 4, along(.25), materials.roof);
    box(14, .4, 4, row - side * 4, 2.4, along(.25), materials.timber);
    box(22, 7, 26, row, 3.5, along(.66), materials.timber); gable(23.5, 5.5, 27, row, 7, along(.66), materials.roof);
    box(.4, 6, 20, row - side * 11.2, 3.2, along(.66), materials.barn);
    box(6, 3, 5, row + side * 4, 1.5, along(.92), materials.barn); gable(7, 2.4, 6, row + side * 4, 3, along(.92), materials.roof);
  } else if (kind === 'farm') {
    // A barn and a lean-to hangar, with a silo, at the edge of the fields.
    box(16, 6, 26, row, 3, along(.3), materials.barn); gable(17.5, 5, 27, row, 6, along(.3), materials.roof);
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 14, 12), materials.stone); silo.position.set(row + side * 13, 7, along(.12)); group.add(silo);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.6, 12), materials.roof); cap.position.set(row + side * 13, 15.3, along(.12)); group.add(cap);
    box(22, 5.5, 26, row, 2.75, along(.75), materials.timber); box(24, .6, 28, row, 5.9, along(.75), materials.roof);
    box(.4, 4.5, 22, row - side * 11.2, 2.4, along(.75), materials.barn);
  } else if (kind === 'alpage') {
    // A herders' chalet on a stone ground floor, a long timber barn and a hay rack, at the pasture's edge.
    box(12, 3, 9, row + side * 3, 1.5, along(.25), materials.stone); box(12, 3.2, 9, row + side * 3, 4.6, along(.25), materials.timber);
    gable(13.5, 4.5, 10, row + side * 3, 6.2, along(.25), materials.roof);
    box(26, 5, 12, row, 2.5, along(.65), materials.timber); gable(27.5, 4.5, 13, row, 5, along(.65), materials.roof);
    box(.4, 4, 18, row - side * 6.2, 2.1, along(.65), materials.barn);
    for (const t of [.9, .94]) box(1.2, 2.4, 6, row + side * 6, 1.2, along(t), materials.timber);
  } else if (kind === 'pass') {
    // A stone mountain refuge with a timber upper floor and a flagpole, and a small hangar, under snow.
    box(14, 3.5, 10, row + side * 3, 1.75, along(.3), materials.stone); box(14, 3, 10, row + side * 3, 5, along(.3), materials.timber);
    gable(15.5, 5, 11, row + side * 3, 6.5, along(.3), materials.snow);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.12, .15, 10, 6), materials.stripe); pole.position.set(row - side * 6, 5, along(.18)); group.add(pole);
    box(.1, 1.4, 2.2, row - side * 6, 9.2, along(.18) + 1.1, materials.beacon);
    box(16, 5.5, 18, row, 2.75, along(.75), materials.stone); gable(17.5, 5.5, 19, row, 5.5, along(.75), materials.snow);
    box(.4, 4.5, 13, row - side * 8.2, 2.4, along(.75), materials.timber);
  } else if (glacier) {
    // A stone refuge with a timber upper floor under a snow-laden roof, a rack of fuel drums and a red snowcat.
    box(13, 3.5, 10, row + side * 3, 1.75, along(.3), materials.stone); box(13, 3, 10, row + side * 3, 5, along(.3), materials.timber);
    gable(14.5, 5, 11, row + side * 3, 6.5, along(.3), materials.snow);
    for (let k = 0; k < 6; k++) { const drum = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .9, 8), materials.roof); drum.position.set(row - side * 4 + (k % 3) * .7, .45, along(.55) + Math.floor(k / 3) * .7); group.add(drum); }
    box(3.4, 1.4, 6.5, row - side * 2, .9, along(.75), materials.barn); box(2.8, 1.6, 2.6, row - side * 2, 2.3, along(.75) - 1.2, materials.glass);
    box(4.2, .9, 7.2, row - side * 2, .45, along(.75), materials.roof);
  } else if (kind === 'altiport') {
    // A timber chalet on a stone base and a small hangar, both under snow-laden roofs.
    box(11, 3, 14, row + side * 4, 1.5, along(.25), materials.stone); box(11, 3, 14, row + side * 4, 4.5, along(.25), materials.timber);
    gable(12.5, 6, 15, row + side * 4, 6, along(.25), materials.snow);
    box(18, 6, 20, row, 3, along(.72), materials.timber); gable(19.5, 6.5, 21, row, 6, along(.72), materials.snow);
    box(.4, 5, 15, row - side * 9.2, 2.6, along(.72), materials.stone);
  } else {
    // Mountain: a stone hut and a small hangar under steep roofs that shed snow.
    box(9, 4, 12, row + side * 4, 2, along(.28), materials.stone); gable(10.5, 5.5, 13, row + side * 4, 4, along(.28), materials.roof);
    box(18, 6.5, 22, row, 3.25, along(.72), materials.stone); gable(19.5, 6, 23, row, 6.5, along(.72), materials.roof);
    box(.4, 5.5, 16, row - side * 9.2, 2.9, along(.72), materials.timber);
  }
  // The windsock stands opposite the apron, by the primary threshold.
  const sock = windsock(group, -side * (W / 2 + 25), at(160), materials);
  // A strip with no lights of its own lights up when an aircraft comes near (pilot-lighting.js).
  if (!airport.lit) group.add(pilotLights(airport, materials.glow, [-side * (W / 2 + 25), at(160)]));
  // Until the first wind, every sock faces the same world direction as Alpine Field's (undoing the group's yaw).
  sock.rotation.y = airport.heading;
  const dressing = dressField(group, airport, materials);
  // A lit field's halos: its runway's, with the dressing's taxiway, beacon and floodlight ones, in one points draw.
  if (edges) group.add(runwayGlow({ edges, half, width: W, length: L }, materials.glow, localGround(group), dressing.lights));
  batchStatic(group, paved ? [{ x: 0, z: 0, length: L, width: W }] : []);
  if (dressing.parts.length) group.add(...dressing.parts);
  return circuitTraffic(withGroup({ ...airport, position: new THREE.Vector3(airport.x, airport.elevation, airport.z), windsock: sock }, group), dressing.update);
}

/** A field whose circuit aircraft moves every frame (not enumerable, like its group, so copies never carry it). */
function circuitTraffic(field, update) { return update ? Object.defineProperty(field, 'animate', { value: update }) : field; }

/** A hub airport (src/hub-airport.js): its own runways, taxiways, terminal and traffic, with the main runway's edge lights and halos. */
function hubField(group, airport, materials) {
  const { runwayLength: L, runwayWidth: W } = airport, half = L / 2, edges = [];
  for (let d = 0; d <= L; d += 60) for (const x of [-1, 1]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(.6, 5, 4), materials.light); light.position.set(x * (W / 2 + 2.5), .9, half - d); group.add(light);
    edges.push(x * (W / 2 + 2.5), .9, half - d);
  }
  const { parts: extra, update } = buildHub(group, airport, { materials, localGround, vaultGeometry });
  const sock = windsock(group, -(W / 2 + 25), half - 160, materials);
  sock.rotation.y = airport.heading;
  const { cross, along: [from, to] } = airport.parallel;
  batchStatic(group, [{ x: 0, z: 0, length: L, width: W }, { x: cross, z: half - (from + to) / 2, length: to - from, width: W }]);
  group.add(runwayGlow({ edges, half, width: W, length: L }, materials.glow, localGround(group)));
  for (const { parent, object } of extra) parent.add(object);
  const field = withGroup({ ...airport, position: new THREE.Vector3(airport.x, airport.elevation, airport.z), windsock: sock }, group);
  // Its traffic moves every frame (not enumerable, like its group, so copies never carry it).
  return Object.defineProperty(field, 'animate', { value: update });
}

// A field's buildings, surfaces and markings are left undrawn beyond AIRPORT_DRAWN,
// where the haze hides about 95% of them even in clear air: in clear weather the fog
// factor at 40 km is about 1 - e^-(40,000 × 0.000043)² ≈ 0.95. Its runway lights
// (the glow points) still draw, so a lit field reads from afar as before.
export const AIRPORT_DRAWN = 40000;
/** The field with its scene group attached, not enumerable, so copies of the field never carry it. */
function withGroup(field, group) { return Object.defineProperty(field, 'group', { value: group }); }
/**
 * Shows or hides a field's meshes by its distance from `position` (its lights always draw);
 * its parked aircraft show their full models within PARKED_DETAIL and their card impostors beyond.
 */
function airportDetail(field, position) {
  const distance = Math.hypot(position.x - field.position.x, position.y - field.position.y, position.z - field.position.z);
  const near = distance - field.runwayLength / 2 < AIRPORT_DRAWN, detailed = distance < PARKED_DETAIL;
  for (const child of field.group.children) if (!child.isPoints) child.visible = near && (!child.userData.lod || (child.userData.lod === 'near') === detailed);
}

/**
 * Every field: Alpine Field built at once (but for its parked aircraft, given `later`),
 * the others as their data now (position included) and their scene later, by the functions in `later`, one field each,
 * which give the field its group, windsock and (the hub) its traffic.
 */
function airports(scene, glow, prepare = () => {}, later = null) {
  const materials = { ...airportMaterials(), glow };
  prepare(materials);
  return AIRPORTS.map(a => {
    if (a === ALPINE_FIELD) return alpineField(scene, materials, later);
    if (!later) return networkField(scene, a, materials);
    const field = { ...a, position: new THREE.Vector3(a.x, a.elevation, a.z), windsock: null };
    later.push(() => {
      const built = networkField(scene, a, materials);
      field.windsock = built.windsock; withGroup(field, built.group);
      if (built.animate) Object.defineProperty(field, 'animate', { value: built.animate });
    });
    return field;
  });
}

/** The roads' centrelines ([x, z] points), before they stop at the water. */
export function roadLines() {
  const roads = [];
  for (const side of [-1, 1]) {
    const line = [];
    for (let i = 0; i <= 210; i++) { const z = -6800 + i * 70; line.push([valleyCurve(z) + side * (1580 + Math.sin(z * .0016) * 90), z]); }
    roads.push(line);
  }
  // Val Verdance's valley road, the shore road around Lac Serein and the plateau track.
  const westRoad = [];
  for (let z = -19000; z <= 17000; z += 80) westRoad.push([westValleyCurve(z) + 520 + Math.sin(z * .0011) * 160, z]);
  const shoreRoad = [], { basin } = SHAPES;
  for (let a = 3.55; a <= 6.35; a += .012) shoreRoad.push([basin.x + Math.cos(a) * basin.rx * 1.14, basin.z - Math.sin(a) * basin.rz * 1.14]);
  const plateauRoad = [];
  for (const [ax, az, bx, bz] of [[15800, 6200, 23800, 3800], [23800, 3800, 25400, -5200], [25400, -5200, 27800, -9000]]) {
    for (let t = 0; t < 1; t += .01) plateauRoad.push([ax + (bx - ax) * t + Math.sin(t * Math.PI) * 300, az + (bz - az) * t]);
  }
  roads.push(westRoad, shoreRoad, plateauRoad);
  // Beyond the Divide: down the Rampe d'Orvane and along Calmeterre's east
  // terrace, up Val Vauclair, along the Aurin shore and across the Cendre tableland.
  const polyline = (points, step = 80) => {
    const line = [];
    for (let k = 0; k < points.length - 1; k++) {
      const [ax, az] = points[k], [bx, bz] = points[k + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / step);
      for (let i = 0; i < n; i++) line.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
    }
    line.push(points.at(-1));
    return line;
  };
  const calmeRoad = [];
  for (let z = -38000; z <= 46000; z += 90) calmeRoad.push([calmeCurve(z) + 3200 + Math.sin(z * .0013) * 200, z]);
  const { sea } = SHAPES, coastRoad = [];
  for (let x = sea.x - sea.rx * .72; x <= sea.x + sea.rx * .74; x += 90) coastRoad.push([x, sea.z - Math.sqrt(1.2 ** 2 - ((x - sea.x) / sea.rx) ** 2) * sea.rz]);
  roads.push(polyline(ROUTES.find(r => r.id === 'rampe-orvane').points.map(([x, z]) => [x, z])), calmeRoad,
    polyline([[50500, -37600], [44800, -39400], [44500, -40200]]), polyline(SHAPES.trough.points.slice(1, 8).reverse()),
    coastRoad,
    polyline([[-40500, -14500], [-44500, -14200], [-47500, -15500], [-50500, -13800]]), polyline([[-47500, -15500], [-48500, -4000], [-49800, 6000], [-50500, 17000], [-48000, 26000]]));
  return roads;
}
/** Each road stops at the water: the shore roads keep to ground above 14 m, those beyond the Divide above 12 m. */
function dryRoads(roads) {
  roads.forEach((line, i) => { const dry = i === 3 || i === 9 ? 14 : i > 4 ? 12 : -Infinity; roads[i] = line.filter(([x, z]) => groundHeight(x, z) > dry); });
  return roads;
}

/** A unit gable roof, its ridge along z, overhanging a unit box by a tenth each side. */
function gableRoof() {
  const roofGeo = new THREE.BufferGeometry();
  const roofVertices = new Float32Array([
    -.6,0,-.6, .6,0,-.6, 0,.55,-.6,
    -.6,0,.6, 0,.55,.6, .6,0,.6,
    -.6,0,-.6, 0,.55,-.6, 0,.55,.6, -.6,0,-.6, 0,.55,.6, -.6,0,.6,
    .6,0,-.6, .6,0,.6, 0,.55,.6, .6,0,-.6, 0,.55,.6, 0,.55,-.6,
  ]);
  roofGeo.setAttribute('position', new THREE.BufferAttribute(roofVertices, 3)); roofGeo.computeVertexNormals();
  return roofGeo;
}

// Village streets: each village grows 3-5 streets out from its centre, paved,
// lined both sides with smaller houses facing the street, a few of them three
// storeys. Drawn from hashes, not the villages' sequences, so the original
// houses and everything planted after them keep their places. A street house
// keeps off an original house, a church's ground, an airfield, the roads and water.
export const STREETS = Object.freeze({ streets: [3, 3], length: [.32, .2], spacing: [19, 8], setback: [8, 4], width: 6, main: 9, shops: .62 });
/** Each village's streets: { points: [[x, z]], houses: [{ x, z, w, d, base, top, angle, look }] } each. */
export function villageStreets(existing = []) {
  const grid = new Map(), cell = (x, z) => Math.floor(x / 50) * 100003 + Math.floor(z / 50);
  const occupy = o => { const key = cell(o.x, o.z); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(o); };
  const free = (x, z, r) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const o of grid.get(cell(x + dx * 50, z + dz * 50)) ?? []) if (Math.hypot(o.x - x, o.z - z) < r + o.r) return false; return true; };
  for (const s of existing) occupy({ x: s.x, z: s.z, r: Math.max(s.w, s.d) * .55 });
  const streets = [];
  VILLAGES.forEach(([cx, cz, spread], v) => {
    // A village the city has grown over has the city's streets instead.
    if (inCity(cx, cz)) return;
    const k = q => hash(v * 211 + q, 7741 + q * 13), count = STREETS.streets[0] + Math.floor(k(1) * (STREETS.streets[1] + 1)), turn = k(2) * Math.PI * 2;
    for (let n = 0; n < count; n++) {
      // The first street is the main street: wider, and its nearer houses are shops of three storeys.
      const main = n === 0, angle = turn + n * Math.PI * 2 / count + (k(10 + n) - .5) * .6, length = spread * (STREETS.length[0] + k(20 + n) * STREETS.length[1]);
      const ux = Math.cos(angle), uz = Math.sin(angle), points = [], houses = [];
      // The street bends a little as it leaves the village.
      const bend = (k(30 + n) - .5) * .5, at = t => { const a = angle + bend * t * t; return [cx + Math.cos(a) * length * t, cz + Math.sin(a) * length * t]; };
      // The paving stops where the street reaches the shore.
      for (let t = 0; t <= 1.0001; t += 15 / length) { const p = at(t); if (groundHeight(p[0], p[1]) < WATER_LEVEL + 6) break; points.push(p); }
      const step = STREETS.spacing[0] + k(40 + n) * STREETS.spacing[1];
      for (let d = 30, m = 0; d < length; d += step, m++) for (const side of [-1, 1]) {
        const q = c => hash(v * 977 + n * 131 + m * 7 + c, side * 31 + c * 5 + 3), t = d / length, [sx, sz] = at(t), [tx, tz] = at(Math.min(1, t + .01));
        if (q(0) < .18) continue;
        const dl = Math.hypot(tx - sx, tz - sz) || 1, ax = (tx - sx) / dl, az = (tz - sz) / dl, w = 8 + q(1) * 4, dd = 10 + q(2) * 5, off = STREETS.width / 2 + STREETS.setback[0] + q(3) * STREETS.setback[1] + w / 2;
        const x = sx - az * off * side, z = sz + ax * off * side, r = Math.max(w, dd) * .55;
        if (!free(x, z, r) || nearChurch(x, z) || onLandmark(x, z) || nearAirport(x, z, onAirfield) || nearSite(x, z, onAirfield) || onRoad(x, z)) continue;
        const g = groundHeight(x, z), gx = (groundHeight(x + 8, z) - g) / 8, gz = (groundHeight(x, z + 8) - g) / 8;
        if (g < 28 || Math.hypot(gx, gz) > .35) continue;
        const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => g + (gx * (ax * dd * a - az * w * b) + gz * (az * dd * a + ax * w * b)) / 2);
        const shop = main && t < STREETS.shops, storeys = shop || q(4) < .14 ? 3 : 2, house = { x, z, w, d: dd, base: Math.min(...corners) - 1.2, top: g + storeys * 3.1 + q(5) * 1.2, angle: Math.atan2(az, ax), look: q(6), r, shop };
        houses.push(house); occupy(house);
      }
      streets.push({ points, houses, main });
    }
  });
  return streets;
}
function buildStreets(scene, existing, bodyGeo, roofGeo) {
  const streets = villageStreets(existing), houses = streets.flatMap(s => s.houses);
  // Each house fronts the street, its ridge along it, in its region's kit (house-kit.js).
  const kit = buildHouses('village streets', houses.map(o => ({ x: o.x, z: o.z, base: o.base, top: o.top, w: o.w, d: o.d, rot: Math.PI / 2 - o.angle, kind: o.shop ? 'shop' : 'house', look: o.look })), houseMaterials());
  // The streets: narrow paved ribbons a touch below the roads, so a road crossing one draws over it.
  const positions = [], indices = [];
  for (const { points, main } of streets) { const half = (main ? STREETS.main : STREETS.width) / 2; points.forEach(([x, z], k) => {
    const [nx, nz] = points[Math.min(k + 1, points.length - 1)], [px, pz] = points[Math.max(k - 1, 0)], l = Math.hypot(nx - px, nz - pz) || 1, ox = (nz - pz) / l * half, oz = -(nx - px) / l * half, base = positions.length / 3;
    const y = Math.max(groundHeight(x, z) + .8, 13.6);
    for (const sign of [-1, 1]) positions.push(x + ox * sign, y, z + oz * sign);
    if (k < points.length - 1) indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geo.setIndex(indices); geo.computeVertexNormals();
  const paving = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x86857c, roughness: 1, side: THREE.DoubleSide }));
  paving.name = 'village streets';
  scene.add(kit, paving);
}

export function buildVillages(scene) {
  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  const roofGeo = gableRoof();
  const spots = [];
  // The original four villages keep their sequence; the regions' draw their own.
  VILLAGES.forEach(([cx, cz, spread, houses], v) => {
    const outer = Math.max(Math.abs(cx), Math.abs(cz)) > CORE.maxX, rand = v < 4 ? random : outer ? outerRandom : regionRandom, ceiling = v < 4 ? 700 : 1400;
    for (let i = 0; i < houses; i++) {
      const x = cx + (rand() - .5) * spread, z = cz + (rand() - .5) * spread, y = groundHeight(x, z);
      if (y < 28 || y > ceiling || Math.abs(groundHeight(x + 12, z) - y) > 10) continue;
      spots.push({ x, y, z, w: 13 + rand() * 12, h: 9 + rand() * 9, d: 17 + rand() * 18, rot: rand() * .45, outer,
        clear: !nearAirport(x, z, onAirfield) && !nearSite(x, z, onAirfield) && !nearChurch(x, z) && !inCity(x, z) && !onSquare(x, z) && !inAurin(x, z) && !inVauclair(x, z) && !inPortSerein(x, z) && !inAirportTown(x, z) && !inVerdance(x, z) && !inBellarive(x, z) && !inSaintAubry(x, z) && !inTowns(x, z) });
    }
  });
  // Every house draws its colours, so the sequence stays as it was; one on an airfield,
  // a church's ground or in the city is then left out. The kit builds the rest by region.
  const houses = [];
  for (const s of spots) {
    const rand = s.outer ? outerRandom : random, look = rand();
    for (let n = 0; n < 5; n++) rand();
    if (!s.clear) continue;
    // The original houses were drawn up to 18 m tall: capped at three storeys, they are houses, not blocks.
    houses.push({ x: s.x, z: s.z, base: s.y - 1, top: s.y - 1 + Math.min(s.h, 9.5), w: s.w, d: s.d, rot: s.rot, kind: 'house', look });
  }
  scene.add(buildHouses('villages', houses, houseMaterials()));
  // Quiet roads: ribbons follow the actual terrain rather than floating.
  // Where a road meets water a bridge carries it from bank to bank; the ribbon stops at each bank.
  const { roads, bridges } = builtRoads(), wet = new Set(bridges.flatMap(b => b.path.slice(1, -1))), across = new Map(bridges.map(b => [b.path[0], b.path.at(-1)]));
  const positions = [], indices = [];
  for (const line of roads) for (let i = 0; i < line.length; i++) {
    const [x, z] = line[i], [nx, nz] = line[Math.min(i + 1, line.length - 1)], [px, pz] = line[Math.max(i - 1, 0)];
    const length = Math.hypot(nx - px, nz - pz) || 1, ox = (nz - pz) / length * 3.8, oz = -(nx - px) / length * 3.8;
    const base = positions.length / 3;
    for (const sign of [-1, 1]) positions.push(x + ox * sign, Math.max(groundHeight(x + ox * sign, z + oz * sign) + 1.1, 14), z + oz * sign);
    // Roads stop short of the airfields rather than crossing a runway.
    const next = line[i + 1];
    if (i < line.length - 1 && Math.hypot(nx - x, nz - z) < 400 && !wet.has(line[i]) && !wet.has(next) && across.get(line[i]) !== next && !nearAirport(x, z, onAirfield) && !nearAirport(nx, nz, onAirfield)
      && !nearSite(x, z, onAirfield) && !nearSite(nx, nz, onAirfield)) indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geo.setIndex(indices); geo.computeVertexNormals();
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x73766b, roughness: 1, side: THREE.DoubleSide });
  const ribbons = new THREE.Mesh(geo, asphalt); ribbons.name = 'roads'; scene.add(ribbons);
  buildBridges(scene, bridges, asphalt);
  // The villages' own streets and houses, after the roads.
  // The squares keep the street houses off too.
  buildStreets(scene, [...spots.filter(s => s.clear), ...villageSquares().map(s => ({ x: s.x, z: s.z, w: s.radius * 2 + 10, d: s.radius * 2 + 10 }))], bodyGeo, roofGeo);
}

// A bridge's deck: the road's height at each bank, raised in a gentle arch so
// the middle clears the water by BRIDGE.clearance (more on a longer span).
export const BRIDGE = Object.freeze({ width: 10, slab: 1.6, parapet: 1.1, dry: 14, clearance: [6, 24], pier: [45, 70] });
const deckEnd = ([x, z]) => Math.max(groundHeight(x, z) + 1.1, 14);

/**
 * Bridges for road centrelines ([x, z] points): each run of points on ground at
 * or below BRIDGE.dry that dips into water (below WATER_LEVEL), between two dry
 * points of the same road. `path` runs bank to bank (the same point arrays as the
 * road's), `length` is its length, `deck(t)` the deck height at fraction t of it.
 */
export function roadBridges(lines) {
  const bridges = [];
  for (const line of lines) {
    for (let i = 1; i < line.length - 1; i++) {
      if (groundHeight(...line[i]) > BRIDGE.dry) continue;
      let j = i, water = false;
      while (j < line.length && groundHeight(...line[j]) <= BRIDGE.dry) { water ||= groundHeight(...line[j]) < WATER_LEVEL; j++; }
      if (water && j < line.length) {
        const path = line.slice(i - 1, j + 1), length = path.slice(1).reduce((sum, p, k) => sum + Math.hypot(p[0] - path[k][0], p[1] - path[k][1]), 0);
        const a = deckEnd(path[0]), b = deckEnd(path.at(-1)), [low, high] = BRIDGE.clearance;
        const rise = Math.max(2, WATER_LEVEL + Math.min(high, low + length / 150) - (a + b) / 2);
        bridges.push(Object.freeze({ path, length, ends: [a, b], deck: t => a + (b - a) * t + rise * Math.sin(Math.PI * t) }));
      }
      i = j;
    }
  }
  return bridges;
}

/** Deck, parapets and road surface merged into two draws; piers instanced in a third. */
function buildBridges(scene, bridges, asphalt) {
  const slabs = [], tops = [], piers = [], dummy = new THREE.Object3D(), { width, slab, parapet } = BRIDGE;
  const piece = (list, w, h, length, y, at, toward) => {
    dummy.position.copy(at); dummy.scale.set(1, 1, 1); dummy.lookAt(toward); dummy.updateMatrix();
    list.push(new THREE.BoxGeometry(w, h, length).translate(0, y, 0).applyMatrix4(dummy.matrix));
  };
  for (const bridge of bridges) {
    // Samples about every 20 m along the path, each at its deck height.
    const samples = [];
    let travelled = 0;
    bridge.path.forEach((p, k) => {
      if (k) {
        const [px, pz] = bridge.path[k - 1], step = Math.hypot(p[0] - px, p[1] - pz), n = Math.max(1, Math.ceil(step / 20));
        for (let s = 1; s <= n; s++) {
          const x = px + (p[0] - px) * s / n, z = pz + (p[1] - pz) * s / n, d = travelled + step * s / n;
          samples.push(new THREE.Vector3(x, bridge.deck(d / bridge.length), z));
        }
        travelled += step;
      } else samples.push(new THREE.Vector3(p[0], bridge.ends[0], p[1]));
    });
    for (let k = 1; k < samples.length; k++) {
      const a = samples[k - 1], b = samples[k], mid = a.clone().add(b).multiplyScalar(.5), length = a.distanceTo(b) + .3;
      piece(slabs, width, slab, length, -slab / 2 + .2, mid, b);
      for (const side of [-1, 1]) piece(slabs, .45, parapet, length, parapet / 2 + .2, mid.clone().add(new THREE.Vector3(b.z - a.z, 0, a.x - b.x).setLength(side * (width / 2 - .25))), b.clone().add(new THREE.Vector3(b.z - a.z, 0, a.x - b.x).setLength(side * (width / 2 - .25))));
      piece(tops, width - 2.4, .12, length, .26, mid, b);
    }
    // Piers stand at even spacing wherever the ground lies well below the deck.
    const spacing = bridge.length > 1000 ? BRIDGE.pier[1] : BRIDGE.pier[0], count = Math.floor(bridge.length / spacing);
    for (let k = 1; k <= count; k++) {
      const at = Math.min(samples.length - 2, Math.round(k * spacing / bridge.length * (samples.length - 1))), p = samples[at], q = samples[at + 1];
      const ground = groundHeight(p.x, p.z), top = p.y - slab + .2;
      if (top - ground < 4) continue;
      dummy.position.set(p.x, ground - 3, p.z); dummy.lookAt(q.x, ground - 3, q.z); dummy.scale.set(width * .7, top - ground + 3, 2.6); dummy.updateMatrix();
      piers.push(dummy.matrix.clone());
    }
  }
  if (!slabs.length) return;
  const concrete = new THREE.MeshStandardMaterial({ color: 0xb3ae9f, roughness: .9 });
  for (const [list, material] of [[slabs, concrete], [tops, asphalt]]) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material); list.forEach(g => g.dispose()); mesh.name = 'bridges'; scene.add(mesh);
  }
  const pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), concrete, piers.length);
  piers.forEach((m, i) => pillars.setMatrixAt(i, m)); pillars.computeBoundingSphere(); pillars.name = 'bridge piers'; scene.add(pillars);
}

// Boats under way (see boats.js): yachts heeling under white or coloured sails
// and motor launches pushing a wake, each round its own loop of open water.
// Their loops are found a few milliseconds a frame after the world loads, and
// each boat sets out as soon as its loop is found.
function paint(geometry, rgba) {
  const colors = new Float32Array(geometry.attributes.position.count * rgba.length);
  for (let i = 0; i < colors.length; i += rgba.length) colors.set(rgba, i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, rgba.length));
  return geometry;
}
function buildFleet(scene) {
  // Every shape's bow points along +z; the hull sits half in the water.
  const hull = new THREE.SphereGeometry(1, 10, 5).scale(1.7, .9, 5.4).deleteAttribute('uv');
  const sail = new THREE.BufferGeometry();
  sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 1, 0, 14, 1, 0, 1.6, -3.9, 0, 11.6, 1.3, 0, 1.6, 1.3, 0, 1.6, 4.9], 3));
  sail.computeVertexNormals();
  const rig = mergeGeometries([paint(sail, [1, 1, 1]), paint(new THREE.BoxGeometry(.22, 13.5, .22).translate(0, 7.6, 1.1).deleteAttribute('uv').toNonIndexed(), [.55, .55, .55])]);
  const cabin = mergeGeometries([new THREE.BoxGeometry(2.3, 1.5, 3.6).translate(0, 1.2, -.6), new THREE.BoxGeometry(2.1, .9, 1.2).translate(0, 2.2, -.2)].map(g => g.deleteAttribute('uv')));
  // A wake: a V of foam spreading behind the stern, white at the stern and fading to nothing.
  const wake = new THREE.BufferGeometry();
  wake.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -.5, 0, -1, -.06, 0, -1, 0, 0, 0, .06, 0, -1, .5, 0, -1, 0, 0, 0, -.08, 0, -1, .08, 0, -1], 3));
  wake.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, .75, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, .75, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, .5, 1, 1, 1, 0, 1, 1, 1, 0], 4));
  const solid = extra => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6, ...extra });
  const meshes = {
    hulls: new THREE.InstancedMesh(hull, solid(), FLEET.boats),
    rigs: new THREE.InstancedMesh(rig, solid({ vertexColors: true, side: THREE.DoubleSide, roughness: .85, emissive: 0x3a3a38 }), FLEET.boats),
    cabins: new THREE.InstancedMesh(cabin, solid(), FLEET.boats),
    wakes: new THREE.InstancedMesh(wake, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), FLEET.boats),
  };
  for (const mesh of Object.values(meshes)) { mesh.count = 0; mesh.frustumCulled = false; mesh.name = 'boats under way'; scene.add(mesh); }
  meshes.wakes.renderOrder = 1;
  const routes = [], kinds = [], dummy = new THREE.Object3D(), color = new THREE.Color();
  const bridges = builtRoads().bridges.flatMap(b => b.path);
  const planning = planBoats(routes, (x, z) => bridges.every(([bx, bz]) => Math.hypot(x - bx, z - bz) > 90));
  let planned = 0;
  function launch(route) {
    // Hulls mostly white, some navy, deep red or varnished wood; most sails white or cream, a few bright.
    const k = route.look, s = hash(Math.floor(route.x), Math.floor(route.z));
    kinds.push({
      kind: route.sail ? 'rigs' : 'cabins',
      hull: (k < .6 ? color.setHSL(.12, .15, .88) : k < .8 ? color.setHSL(.62, .55, .22) : k < .9 ? color.setHSL(.99, .6, .3) : color.setHSL(.07, .55, .32)).clone(),
      top: (route.sail ? (s < .7 ? color.setHSL(.13, .3, .92 + s * .05) : color.setHSL(s * 3 % 1, .7, .55)) : color.setHSL(.12, .1, .9)).clone(),
    });
  }
  // Only boats near enough to be drawn are posed and drawn, packed to the front of each mesh; see SMALLEST_DRAWN.
  function update(time, budget, eye) {
    if (planned < FLEET.boats && budget > 0) {
      const start = performance.now();
      while (performance.now() - start < budget && !planning.next().done);
      while (planned < routes.length) launch(routes[planned++]);
    }
    let n = 0;
    const tops = { rigs: 0, cabins: 0 };
    routes.forEach((route, i) => {
      const size = route.size, range = BOAT_LENGTH * size / SMALLEST_DRAWN, { kind, hull, top: topColor } = kinds[i];
      if (eye && Math.hypot(eye.x - route.x, eye.y - WATER_LEVEL, eye.z - route.z) - route.rx > range) return;
      const { x, z, heading } = boatPose(route, time);
      if (eye && Math.hypot(eye.x - x, eye.y - WATER_LEVEL, eye.z - z) > range) return;
      const bob = Math.sin(time * .9 + i) * .12, roll = (route.sail ? .1 * Math.sign(route.speed) : 0) + Math.sin(time * .72 + i) * .03, top = tops[kind]++;
      dummy.position.set(x, WATER_LEVEL + .4 + bob, z); dummy.rotation.set(0, Math.PI / 2 - heading, roll, 'YXZ'); dummy.scale.setScalar(size); dummy.updateMatrix();
      meshes.hulls.setMatrixAt(n, dummy.matrix); meshes[kind].setMatrixAt(top, dummy.matrix);
      meshes.hulls.setColorAt(n, hull); meshes[kind].setColorAt(top, topColor);
      // The wake lies flat on the water from the stern and grows with speed.
      const reach = Math.abs(route.speed) * (route.sail ? 1.6 : 2.4);
      dummy.position.set(x - Math.cos(heading) * 4.8 * size, WATER_LEVEL + .05, z - Math.sin(heading) * 4.8 * size); dummy.rotation.set(0, Math.PI / 2 - heading, 0); dummy.scale.set(size * (2 + reach * .25), 1, reach); dummy.updateMatrix();
      meshes.wakes.setMatrixAt(n++, dummy.matrix);
    });
    meshes.hulls.count = meshes.wakes.count = n; meshes.rigs.count = tops.rigs; meshes.cabins.count = tops.cabins;
    for (const mesh of Object.values(meshes)) uploadDrawn(mesh);
  }
  return { update, routes, meshes };
}

// Traffic (see traffic.js): the roads as unbroken runs for vehicles to drive,
// over the bridges too. A run stops where the road stops short of an airfield
// or the ribbon has a gap. The ribbon is straight between centreline points up
// to 90 m apart, so a run is sampled every TRAFFIC_STEP metres at the higher of
// the ribbon and the ground, and over a bridge at the deck's arch. Yields every
// a few dozen points with the runs finished so far, so they can be laid out
// over frames after the world loads.
const TRAFFIC_STEP = 25;
export function* planTrafficRuns() {
  const { roads, bridges } = builtRoads(), onBridge = new Map();
  for (const bridge of bridges) {
    let d = 0;
    bridge.path.forEach((p, k) => { if (k) d += Math.hypot(p[0] - bridge.path[k - 1][0], p[1] - bridge.path[k - 1][1]); onBridge.set(p, { bridge, d }); });
  }
  const surface = (x, z) => Math.max(groundHeight(x, z) + 1.1, 14);
  let ready = [], count = 0;
  for (const line of roads) {
    let run = [], prev = null;
    const end = () => { if (run.length > 1) ready.push(makeRun(run)); run = []; };
    for (const p of line) {
      if (++count % 40 === 0) yield ready.splice(0);
      const [x, z] = p;
      if (nearAirport(x, z, onAirfield) || nearSite(x, z, onAirfield) || (prev && Math.hypot(x - prev[0], z - prev[1]) >= 400)) { end(); prev = null; }
      if (nearAirport(x, z, onAirfield) || nearSite(x, z, onAirfield)) continue;
      if (!prev) { run.push([x, z, surface(x, z)]); prev = p; continue; }
      const a = onBridge.get(prev), b = onBridge.get(p), bridge = a && b && a.bridge === b.bridge ? b.bridge : null;
      // The ribbon runs straight from the previous centreline point's surface to this one's.
      const ya = surface(prev[0], prev[1]), yb = surface(x, z), n = Math.max(1, Math.ceil(Math.hypot(x - prev[0], z - prev[1]) / (bridge ? 20 : TRAFFIC_STEP)));
      for (let k = 1; k <= n; k++) {
        const t = k / n, px = prev[0] + (x - prev[0]) * t, pz = prev[1] + (z - prev[1]) * t;
        if (bridge) { run.push([px, pz, bridge.deck((a.d + (b.d - a.d) * t) / bridge.length) + .46]); continue; }
        const ribbon = ya + (yb - ya) * t, ground = surface(px, pz);
        // Where the ground rises well through the ribbon the road is buried in the hillside: no traffic there.
        if (ground > ribbon + 4) { end(); continue; }
        run.push([px, pz, Math.max(ribbon, ground)]);
      }
      prev = p;
    }
    end();
  }
  yield ready;
}
/** All the traffic runs at once. */
export function trafficRuns() {
  const runs = [];
  for (const some of planTrafficRuns()) runs.push(...some);
  return runs;
}
// Boats and road vehicles are drawn only while they would be at least
// SMALLEST_DRAWN radians long: half a pixel on a 1600 × 830 view with the 54°
// camera. Beyond that a car (VEHICLE_LENGTH) is gone into the haze anyway, and
// skipping it saves posing, uploading and drawing it every frame.
export const SMALLEST_DRAWN = (54 * Math.PI / 180) / 830 / 2, VEHICLE_LENGTH = { car: 4.3, van: 5.2, bus: 12, lorry: 9.8, tractor: 6 }, BOAT_LENGTH = 10.8;
/** Send the GPU only the instances drawn this frame, not the mesh's whole capacity. */
function uploadDrawn(mesh) {
  for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
    if (!attribute) continue;
    attribute.clearUpdateRanges();
    if (mesh.count) { attribute.addUpdateRange(0, mesh.count * attribute.itemSize); attribute.needsUpdate = true; }
  }
}
/** The least distance from `eye` to a traffic run (from a circle round it, worked out once). */
function runDistance(run, eye) {
  if (!run.bounds) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, z, y] of run.points) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const x = (minX + maxX) / 2, y = (minY + maxY) / 2, z = (minZ + maxZ) / 2;
    run.bounds = { x, y, z, r: Math.hypot(maxX - x, maxY - y, maxZ - z) + 5 };
  }
  const b = run.bounds;
  return Math.hypot(eye.x - b.x, eye.y - b.y, eye.z - b.z) - b.r;
}
/**
 * Tractors working the fields round the eye (vehicles.js), found a cell at a time and
 * posed each frame on the ground: up and down their fields, a lane over at each headland.
 */
function buildTractors(scene) {
  const T = TRACTORS, ground = (x, z) => Math.max(groundHeight(x, z), drawnHeight(x, z));
  const m = new THREE.InstancedMesh(tractorGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .6, metalness: .1 }), 400);
  m.count = 0; m.frustumCulled = false; m.name = 'tractors'; scene.add(m);
  const cells = new Map(), dummy = new THREE.Object3D(), color = new THREE.Color();
  let key = null, active = [];
  function update(time, eye) {
    if (!eye) return;
    const ci = Math.floor(eye.x / T.cell), cj = Math.floor(eye.z / T.cell), now = ci * 100003 + cj, reach = Math.ceil(T.range / T.cell);
    if (now !== key) {
      key = now; active = [];
      for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
        const k = i * 100003 + j;
        if (!cells.has(k)) cells.set(k, tractorCell(i, j, groundHeight));
        active.push(...cells.get(k));
      }
      if (cells.size > 4000) cells.clear();
    }
    let n = 0;
    for (const t of active) {
      if (n >= m.instanceMatrix.count) break;
      const p = tractorPose(t, time);
      if (Math.hypot(p.x - eye.x, p.z - eye.z) > T.range) continue;
      // Green, red, blue or orange: the makes' colours.
      dummy.position.set(p.x, ground(p.x, p.z), p.z); dummy.rotation.set(0, Math.PI / 2 - p.heading, 0); dummy.updateMatrix();
      m.setMatrixAt(n, dummy.matrix); m.setColorAt(n++, color.set([0x2f7d32, 0xc0392b, 0x1f5fa8, 0xe67e22][Math.floor(t.look * 4)]));
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  return { update };
}

function buildTraffic(scene) {
  // Noses along +z, wheels on the road: cars, vans, postbuses and lorries with their glass, tyres and lamps (vehicles.js).
  const mesh = (geometry, capacity) => {
    const m = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .45, metalness: .2 }), capacity);
    m.count = 0; m.frustumCulled = false; m.name = 'traffic'; scene.add(m);
    return m;
  };
  const meshes = { car: mesh(carGeometry(), 4000), van: mesh(vanGeometry(), 900), bus: mesh(busGeometry(), 300), lorry: mesh(lorryGeometry(), 800) };
  const lists = { car: [], van: [], bus: [], lorry: [] }, color = new THREE.Color(), dummy = new THREE.Object3D();
  const vehicleLights = createMovingLights(scene, 4000, LIT);
  const planning = planTrafficRuns();
  let runs = 0, planned = false;
  function add(v) {
    const kind = v.kind ?? (v.lorry ? 'lorry' : 'car'), list = lists[kind], m = meshes[kind], k = v.look;
    if (list.length >= m.instanceMatrix.count) return;
    // Cars in white, silver, black, red, blue or the odd yellow; vans white or silver; the postbuses yellow; lorries with
    // white, red or blue boxes. Each keeps its colour, set again wherever it is packed among the vehicles drawn.
    if (kind === 'bus') color.setRGB(.95, .72, .08);
    else if (kind === 'van') color.setHSL(.6, .03, k < .6 ? .9 : .6);
    else if (v.lorry) color.setHSL(k < .55 ? 0 : k < .78 ? .99 : .6, k < .55 ? 0 : k < .78 ? .65 : .55, k < .55 ? .88 : k < .78 ? .38 : .35);
    else if (k < .28) color.setHSL(0, 0, .85); else if (k < .5) color.setHSL(.6, .04, .55); else if (k < .66) color.setHSL(0, 0, .07);
    else if (k < .8) color.setHSL(.99, .7, .35); else if (k < .94) color.setHSL(.61, .6, .3); else color.setHSL(.13, .8, .5);
    v.color = color.clone();
    list.push(v);
  }
  // Only vehicles near enough to be drawn are posed and drawn, packed to the front of each mesh; see SMALLEST_DRAWN.
  function update(time, budget, eye) {
    if (!planned && budget > 0) {
      const start = performance.now();
      while (performance.now() - start < budget) {
        const step = planning.next();
        if (step.done) { planned = true; break; }
        for (const run of step.value) runVehicles(run, runs++).forEach(add);
      }
    }
    for (const kind of ['car', 'van', 'bus', 'lorry']) {
      const m = meshes[kind], range = VEHICLE_LENGTH[kind] / SMALLEST_DRAWN;
      let n = 0;
      for (const v of lists[kind]) {
        if (eye && runDistance(v.run, eye) > range) continue;
        const { x, y, z, heading } = vehiclePose(v, time);
        if (eye && Math.hypot(eye.x - x, eye.y - y, eye.z - z) > range) continue;
        dummy.position.set(x, y, z); dummy.rotation.set(0, Math.PI / 2 - heading, 0); dummy.updateMatrix();
        m.setMatrixAt(n, dummy.matrix); m.setColorAt(n++, v.color);
      }
      m.count = n; uploadDrawn(m);
    }
    // After dark every vehicle within sight carries its lights, far beyond where its body is drawn: streams of white
    // and red along the roads seen from the air (night-lights.js).
    if (LIT.value > .01 && eye) {
      let n = 0;
      for (const kind of ['car', 'van', 'bus', 'lorry']) for (const v of lists[kind]) {
        if (runDistance(v.run, eye) > VEHICLE_LIGHTS.range) continue;
        const { x, y, z, heading } = vehiclePose(v, time);
        vehicleLights.write(n++, x, y, z, heading);
      }
      vehicleLights.done(n);
    } else vehicleLights.update();
  }
  return { update };
}

// Wind farms (see windfarms.js): a tapering tower and nacelle per turbine, and
// a rotor of three blades turning on its hub. A turbine that would stand on a
// road, in a farmyard or on a landmark's ground is left out of its row.
function buildWindFarms(scene) {
  const turbines = windFarms().flatMap(f => f.turbines).filter(t => !nearRoad(t.x, t.z) && !nearFarmstead(t.x, t.z) && !onLandmark(t.x, t.z));
  const { hub, blade } = WIND;
  // Facing +z: the nacelle runs back from the hub, the tower stands under it.
  const mast = mergeGeometries([
    new THREE.CylinderGeometry(1.5, 2.6, hub, 12, 1, true).translate(0, hub / 2, 0),
    new THREE.BoxGeometry(3.2, 3.4, 10).translate(0, hub + .6, -2.4),
  ].map(g => g.deleteAttribute('uv')));
  const parts = [new THREE.SphereGeometry(1.7, 10, 6).scale(1, 1, 1.5).translate(0, 0, 3)];
  for (let k = 0; k < 3; k++) {
    // A blade: broad at the root, tapering to the tip, a little twisted.
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute([-1.3, 1.5, 0, 1.3, 1.5, .2, .35, blade, 0, -1.3, 1.5, 0, .35, blade, 0, -.25, blade, -.05], 3));
    b.rotateZ(k * Math.PI * 2 / 3).translate(0, 0, 3.4);
    parts.push(b);
  }
  const rotor = mergeGeometries(parts.map(g => (g.deleteAttribute('uv'), g.deleteAttribute('normal'), g.index ? g.toNonIndexed() : g)));
  rotor.computeVertexNormals();
  const white = side => new THREE.MeshStandardMaterial({ color: 0xeef0ee, roughness: .5, metalness: .1, side });
  const masts = new THREE.InstancedMesh(mast, white(THREE.FrontSide), Math.max(1, turbines.length));
  const rotors = new THREE.InstancedMesh(rotor, white(THREE.DoubleSide), Math.max(1, turbines.length));
  const dummy = new THREE.Object3D(), yaw = Math.PI / 2 - WIND.facing, fx = Math.cos(WIND.facing), fz = Math.sin(WIND.facing);
  turbines.forEach((t, i) => {
    dummy.position.set(t.x, t.ground - 1, t.z); dummy.rotation.set(0, yaw, 0); dummy.updateMatrix(); masts.setMatrixAt(i, dummy.matrix);
  });
  for (const m of [masts, rotors]) { m.count = turbines.length; m.name = 'wind farms'; scene.add(m); }
  masts.computeBoundingSphere();
  // The rotors turn, so their bounds are the masts' with room for the blades.
  rotors.frustumCulled = false;
  function update(time) {
    turbines.forEach((t, i) => {
      dummy.position.set(t.x + fx * 1.2, t.ground - 1 + hub + .6, t.z + fz * 1.2); dummy.rotation.set(0, yaw, rotorAngle(t, time), 'YXZ'); dummy.updateMatrix();
      rotors.setMatrixAt(i, dummy.matrix);
    });
    rotors.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { update, turbines };
}

// Herds: cows or sheep grazing a pasture field by a farmstead (pasture is the
// field crop below .16 the shader paints as grass). Each herd keeps inside its
// own field, clear of its hedges and lanes, and is drawn only near the camera.
export const HERD = Object.freeze({ cows: .6, size: [8, 12], spread: 34, range: 3200, search: 140 });
let herdList = null;
/** The herds: { x, z, cows, animals: [{ x, z, heading, look }] } each, the same on every call. */
export function herds() {
  if (herdList) return herdList;
  herdList = [];
  for (const farm of farmsteads()) {
    // The nearest pasture field within reach of the farmhouse.
    let field = null;
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = farm.x + dx * HERD.search, z = farm.z + dz * HERD.search, f = fieldAt(x, z);
      if (f.farmed && f.crop < .16 && f.side > 10 && f.end > 10 && f.lane > 12 && !nearFarmstead(x, z)) { field = { ...f, at: [x, z] }; break; }
    }
    if (!field) continue;
    const [cx, cz] = field.at, h = groundHeight(cx, cz), gx = (groundHeight(cx + 20, cz) - h) / 20, gz = (groundHeight(cx, cz + 20) - h) / 20;
    if (farmable(1 - 1 / Math.hypot(1, gx, gz), h) < .8) continue;
    const k = q => hash(Math.floor(farm.x) + q * 13, Math.floor(farm.z) + q * 7), cows = k(1) < HERD.cows, count = HERD.size[0] + Math.floor(k(2) * (HERD.size[1] + 1)), animals = [];
    for (let n = 0; n < count * 3 && animals.length < count; n++) {
      // Loosely bunched about the herd's centre, a few strays further out.
      const r = HERD.spread * Math.sqrt(k(10 + n)) * (k(200 + n) < .15 ? 1.8 : 1), a = k(400 + n) * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const f = fieldAt(x, z);
      if (f.field !== field.field || f.strip !== field.strip || f.block[0] !== field.block[0] || f.block[1] !== field.block[1] || f.side < 3 || f.end < 3) continue;
      if (animals.some(o => Math.hypot(o.x - x, o.z - z) < (cows ? 3.2 : 1.8))) continue;
      animals.push({ x, z, heading: k(600 + n) * Math.PI * 2, look: k(800 + n) });
    }
    if (animals.length >= 4) herdList.push({ x: cx, z: cz, cows, animals });
  }
  return herdList;
}
function buildHerds(scene) {
  // Noses along +z. A cow: barrel, head and four legs; a sheep: a woolly body and a dark head.
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).deleteAttribute('uv');
  const legs = (w, h, x, z) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => box(w, h, w, a * x, h / 2, b * z));
  const cowShape = mergeGeometries([box(1.1, .95, 2.2, 0, 1.25, 0), box(.55, .55, .7, 0, 1.45, 1.35), ...legs(.22, .8, .38, .8)]);
  const sheepShape = mergeGeometries([paint(box(.85, .7, 1.25, 0, .78, 0), [1, 1, 1]), paint(box(.36, .38, .45, 0, .9, .78), [.22, .2, .18]), ...legs(.14, .45, .28, .42).map(g => paint(g, [.25, .22, .2]))]);
  const material = extra => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, ...extra });
  const dummy = new THREE.Object3D(), color = new THREE.Color(), tiles = new Map();
  for (const herd of herds()) {
    const key = Math.floor((herd.x - WORLD.minX) / WORLD.tileSize) * 100 + Math.floor((herd.z - WORLD.minZ) / WORLD.tileSize);
    if (!tiles.has(key)) tiles.set(key, { cows: [], sheep: [] });
    tiles.get(key)[herd.cows ? 'cows' : 'sheep'].push(...herd.animals);
  }
  // One pair of draws for each tile's herds, shown only when the tile's herds are near.
  const meshes = [];
  for (const { cows, sheep } of tiles.values()) for (const [list, isCow] of [[cows, true], [sheep, false]]) {
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(isCow ? cowShape : sheepShape, material(isCow ? {} : { vertexColors: true }), list.length);
    list.forEach((o, i) => {
      // Placed on the ground's level for now; each animal stands on its own ground once its herd first comes near.
      dummy.position.set(o.x, 0, o.z); dummy.rotation.set(0, o.heading, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      // Cows brown, black, fawn or white; sheep a creamy white, a few grey.
      if (isCow) color.setHSL(...(o.look < .35 ? [.06, .5, .22] : o.look < .6 ? [0, 0, .06] : o.look < .8 ? [.09, .45, .45] : [.1, .1, .82]));
      else color.setHSL(.12, .15, o.look < .85 ? .86 : .55);
      mesh.setColorAt(i, color);
    });
    mesh.computeBoundingSphere(); mesh.name = 'herds'; mesh.visible = false; mesh.userData.animals = list;
    meshes.push(mesh); scene.add(mesh);
  }
  function settle(mesh) {
    mesh.userData.animals.forEach((o, i) => {
      dummy.position.set(o.x, groundHeight(o.x, o.z), o.z); dummy.rotation.set(0, o.heading, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.userData.settled = true;
  }
  function update(position) {
    for (const mesh of meshes) {
      const c = mesh.boundingSphere.center, near = Math.hypot(position.x - c.x, position.z - c.z) - mesh.boundingSphere.radius < HERD.range;
      if (near && !mesh.userData.settled) settle(mesh);
      mesh.visible = near;
    }
  }
  return { update };
}

// Birds (see birds.js): the flocks of the tiles around the camera, those within
// BIRD_RANGE posed each frame into one instanced draw. Wings beat in the vertex
// shader: each instance carries its flap rate, amplitude and phase.
export const BIRD_RANGE = 3000;
const BIRD_COLOURS = { buzzard: [.08, .45, .2], gull: [.6, .05, .9], starling: [.7, .1, .1] };
export function buildBirds(scene) {
  // Nose along +z, wings out along x; `wing` is how far out along the wing a vertex is.
  const shape = new THREE.BufferGeometry();
  // A body with some depth, so a bird seen level still shows; wings raised in a shallow V and swept, each in two panels.
  const body = [0, .06, .55, 0, -.1, .1, 0, .04, -.5, 0, -.1, .1, 0, -.04, -.45, 0, .04, -.5, -.06, 0, .3, .06, 0, .3, 0, 0, -.5];
  const tail = [-.14, 0, -.38, 0, 0, -.62, .14, 0, -.38];
  const left = [0, 0, .2, -.5, .1, .1, 0, 0, -.22, -.5, .1, .1, -.5, .1, -.24, 0, 0, -.22, -.5, .1, .1, -1, .28, -.12, -.5, .1, -.24];
  const right = [0, 0, .2, 0, 0, -.22, .5, .1, .1, .5, .1, .1, 0, 0, -.22, .5, .1, -.24, .5, .1, .1, .5, .1, -.24, 1, .28, -.12];
  shape.setAttribute('position', new THREE.Float32BufferAttribute([...body, ...tail, ...left, ...right], 3));
  const wing = [...body, ...tail, ...left, ...right].filter((_, k) => k % 3 === 0).map(x => Math.abs(x) > .2 ? Math.abs(x) : 0);
  shape.setAttribute('wing', new THREE.Float32BufferAttribute(wing, 1));
  shape.computeVertexNormals();
  const capacity = 1500, flap = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  shape.setAttribute('flap', flap);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, side: THREE.DoubleSide });
  const clock = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.birdTime = clock;
    shader.vertexShader = 'attribute float wing;\nattribute vec3 flap;\nuniform float birdTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      // Up and down about the shoulder: flap.x the rate, flap.y the amplitude, flap.z the phase.
      transformed.y += sin(birdTime * flap.x + flap.z) * flap.y * wing;`);
  };
  const mesh = new THREE.InstancedMesh(shape, material, capacity);
  mesh.count = 0; mesh.frustumCulled = false; mesh.name = 'birds'; scene.add(mesh);
  const tiles = new Map(), dummy = new THREE.Object3D(), color = new THREE.Color();
  function update(time, position) {
    clock.value = time;
    const ti = Math.floor((position.x - WORLD.minX) / WORLD.tileSize), tj = Math.floor((position.z - WORLD.minZ) / WORLD.tileSize);
    let n = 0, found = false;
    for (let j = tj - 1; j <= tj + 1; j++) for (let i = ti - 1; i <= ti + 1; i++) {
      if (i < 0 || j < 0 || i >= WORLD.tiles || j >= WORLD.tiles) continue;
      const key = j * WORLD.tiles + i;
      // At most one new tile's flocks a frame (about 10 ms of ground heights).
      if (!tiles.has(key)) { if (found) continue; tiles.set(key, tileFlocks(i, j)); found = true; }
      for (const flock of tiles.get(key)) {
        if (Math.hypot(flock.x - position.x, flock.z - position.z) > BIRD_RANGE + flock.radius) continue;
        // A bird further than `seen` would be under half a pixel (see SMALLEST_DRAWN), so it is
        // neither posed, uploaded nor drawn: most starlings in range are. No bird strays more
        // than twice the flock's radius plus 30 m from its centre.
        const kind = BIRDS.kinds[flock.kind], seen = kind.span / SMALLEST_DRAWN;
        if (Math.hypot(flock.x - position.x, flock.y - position.y, flock.z - position.z) - flock.radius * 2 - 30 > seen) continue;
        for (const bird of flock.birds) {
          if (n >= capacity) break;
          const p = birdPose(flock, bird, time);
          if (Math.hypot(p.x - position.x, p.y - position.y, p.z - position.z) > seen) continue;
          dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, Math.PI / 2 - p.heading, -p.bank, 'YXZ'); dummy.scale.setScalar(kind.span / 2); dummy.updateMatrix();
          mesh.setMatrixAt(n, dummy.matrix); mesh.setColorAt(n, color.setHSL(...BIRD_COLOURS[flock.kind]));
          // Buzzards mostly soar, beating their wings now and then.
          flap.setXYZ(n, kind.flap[0] * bird.speed / kind.speed, kind.flap[1] * (flock.kind === 'buzzard' && Math.sin(time * .25 + bird.phase) < .7 ? .2 : 1), bird.flap);
          n++;
        }
      }
    }
    // Tiles far behind are forgotten; they are found again the same if the camera returns.
    if (tiles.size > 16) for (const key of tiles.keys()) { const i = key % WORLD.tiles, j = Math.floor(key / WORLD.tiles); if (Math.abs(i - ti) > 2 || Math.abs(j - tj) > 2) tiles.delete(key); }
    // Only the birds drawn this frame go to the GPU, not all 1500.
    mesh.count = n; uploadDrawn(mesh);
    flap.clearUpdateRanges(); if (n) { flap.addUpdateRange(0, n * 3); flap.needsUpdate = true; }
  }
  return { update, mesh };
}

// What covers the ground at (x, z), for the ground cover near the camera:
// grass and flowers on meadow and pasture, stalks on the wheat, dry grass on
// the hay, boulders on the high and steep ground; none on water, roads,
// airfields, farmyards, landmarks, ploughed or growing crops, vines or under woods.
const coverSlopes = new Map();
export function classifyGround(x, z) {
  const at = classifyAt(x, z);
  if (at) at.slope = lastCoverSlope;
  return at;
}
let lastCoverSlope = 0;
function classifyAt(x, z) {
  const y = groundHeight(x, z);
  if (y < WATER_LEVEL + 1.5) return null;
  // The slope is worked out once for each 32 m cell.
  const key = Math.floor(x / 32) * 100003 + Math.floor(z / 32);
  let slope = coverSlopes.get(key);
  if (slope === undefined) {
    const cx = (Math.floor(x / 32) + .5) * 32, cz = (Math.floor(z / 32) + .5) * 32, h = groundHeight(cx, cz);
    slope = 1 - 1 / Math.hypot(1, (groundHeight(cx + 12, cz) - h) / 12, (groundHeight(cx, cz + 12) - h) / 12);
    if (coverSlopes.size > 20000) coverSlopes.clear();
    coverSlopes.set(key, slope);
  }
  lastCoverSlope = slope;
  // The Vérane: nothing grows in its water; reeds stand along its edges.
  // Argent 2000's pistes and lift lines: snow, not grass.
  if (onPiste(x, z)) return null;
  if (nearRiver(x, z)) {
    const d = Math.abs(x - riverX(z)) - riverHalf(z);
    if (d < 2 || y < WATER_LEVEL + 1.5) return null;
    if (d < 7) return { y, cover: 'reeds' };
  }
  // Boulders on the steep ground below the high peaks and on the scree above the meadows; snow lies on the gentle ground higher up.
  if (slope > .4) return { y, cover: y < 2600 ? 'rock' : null };
  if (y > 1400 && slope > .12) return { y, cover: 'rock' };
  if (y > 1550) return null;
  if (onRoad(x, z) || nearFarmstead(x, z) || onLandmark(x, z)) return null;
  for (const a of AIRPORTS) if (Math.abs(x - a.x) < a.runwayLength + 400 && Math.abs(z - a.z) < a.runwayLength + 400 && onAirfield(a, x, z)) return null;
  // Ferns and bracken along the woods' edges and under their outer trees; deeper in, the woods' own floor.
  const wooded = canopyAt(x, z, y, slope);
  if (wooded > .8 || (mayBeVineyard(x, z, y) && inVineyard(x, z, y))) return null;
  if (wooded > .25) return { y, cover: 'edge' };
  const f = fieldAt(x, z);
  if (f.farmed && farmable(slope, y) > .5) {
    if (f.crop < .16 || f.crop >= .88) return { y, cover: 'meadow', bloom: meadowBloom(x, z, y, slope) };
    if (f.crop < .32) return { y, cover: 'wheat' };
    if (f.crop < .46) return { y, cover: 'young' };
    if (f.crop < .58) return { y, cover: 'maize' };
    if (f.crop >= .7 && f.crop < .82) return { y, cover: 'dry', field: f.crop, angle: FIELD.angle + (hash(f.block[0], f.block[1]) - .5) * FIELD.turn };
    if (f.crop >= .82) return { y, cover: 'rape' };
    return null;
  }
  return y > 1150 && slope > .2 ? { y, cover: 'rock' } : { y, cover: 'meadow', bloom: meadowBloom(x, z, y, slope) };
}

function buildBoats(scene) {
  const boats = [];
  for (const [x, z, angle] of [[-390, 50, .5], [240, -3200, -.6], [-400, 2900, 1.3], [250, 1300, -.3], [-5200, 21800, .9], [3600, 25600, -1.1], [9000, 26400, 2.2], [-400, 29600, .2], [-6800, 27400, -.5],
    [-2500, 51500, .4], [9500, 50000, -1], [-16000, 53800, 2], [39500, -41300, 1.2], [-55600, -10200, .8]]) {
    if (groundHeight(x, z) > 9) continue;
    const boat = new THREE.Group(); boat.position.set(x, 11, z); boat.rotation.y = angle;
    const hull = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 7), new THREE.MeshStandardMaterial({ color: 0xe7e5db, roughness: .55 })); hull.scale.set(.72, .35, 1.9); boat.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, 22, 5), new THREE.MeshStandardMaterial({ color: 0xa8b0ad })); mast.position.y = 11; boat.add(mast);
    const sailGeo = new THREE.BufferGeometry(); sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 21, 0, 0, 3, 0, 0, 3, 8.7], 3)); sailGeo.computeVertexNormals();
    boat.add(new THREE.Mesh(sailGeo, new THREE.MeshStandardMaterial({ color: 0xf6f1da, side: THREE.DoubleSide, roughness: .85 })));
    scene.add(boat); boats.push(boat);
  }
  return boats;
}

/** `workers` (world-workers.js) start the forest and terrain workers; without them the main thread builds everything. */
export function createWorld(scene, renderer, workers = null) {
  // Far parked aircraft are drawn as card impostors, their views drawn with this renderer (parked-aircraft.js).
  useImpostorRenderer(renderer);
  // The ground textures are synthesised in a worker from the start, alongside the world's own building.
  const synthesising = surfacesInWorker(workers?.surfaces, () => { if (wantTextures) texturedGround(terrainMeshes[0].material, true); });
  scene.background = new THREE.Color(0xa5c5d3);
  scene.fog = new THREE.FogExp2(0xb8d3dd, .000043);
  const sky = new Sky(); sky.scale.setScalar(380000); scene.add(sky);
  const skyUniforms = sky.material.uniforms;
  skyUniforms.turbidity.value = 3.2; skyUniforms.rayleigh.value = 1.65; skyUniforms.mieCoefficient.value = .0035; skyUniforms.mieDirectionalG.value = .82;
  const sunDirection = new THREE.Vector3(-.55, .55, -.8).normalize(); skyUniforms.sunPosition.value.copy(sunDirection);
  const hemi = new THREE.HemisphereLight(0xc9e7ff, 0x666445, 1.55); scene.add(hemi);
  // The active aircraft reflects the actual sky. Only the object handed to
  // reflectSky() samples it: on the terrain and forest it would cost a lot and
  // add little. A new aircraft replaces the previous one, so nothing is retained.
  let pmrem = new THREE.PMREMGenerator(renderer);
  const environmentScene = new THREE.Scene();
  const environmentSky = new THREE.Mesh(sky.geometry, sky.material); environmentSky.scale.setScalar(50);
  const environmentGround = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshBasicMaterial({ color: 0x3d4630 }));
  environmentGround.rotation.x = -Math.PI / 2; environmentGround.position.y = -6;
  environmentScene.add(environmentSky, environmentGround);
  let environment, environmentIntensity = .7;
  let reflective = null;
  function applyEnvironment(root) {
    if (!environment) return;
    root.traverse(object => {
      const material = object.material;
      if (!material?.isMeshStandardMaterial) return;
      material.userData.skyReflection ??= material.envMapIntensity;
      material.envMap = environment.texture; material.envMapIntensity = material.userData.skyReflection * environmentIntensity; material.needsUpdate = true;
    });
  }
  function refreshEnvironment() {
    if (renderer.getContext().isContextLost()) return;
    environment?.dispose();
    environment = pmrem.fromScene(environmentScene, 0, .1, 200);
    if (reflective) applyEnvironment(reflective);
  }
  // Render-target pixels cannot be re-uploaded like ordinary textures. Rebuild
  // the aircraft's sky reflection after Three.js restores the WebGL renderer.
  renderer.domElement.addEventListener('webglcontextlost', () => {
    environment?.dispose();
    environment = null;
    pmrem.dispose();
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    pmrem = new THREE.PMREMGenerator(renderer);
    refreshEnvironment();
  });
  function reflectSky(root) { reflective = root; applyEnvironment(root); }
  const sun = new THREE.DirectionalLight(0xfff0da, 3.25); sun.position.copy(sunDirection).multiplyScalar(7000); sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP); sun.shadow.camera.near = 10; sun.shadow.camera.far = 17000; sun.shadow.bias = -.00015;
  scene.add(sun, sun.target);
  const sunFlare = createSunFlare(scene), viewSize = new THREE.Vector2();
  // The aircraft is the only thing that casts a shadow, and the sun's target
  // follows it, so the shadow camera frames just the aircraft (with room for its
  // moving parts) rather than 1.8 km of terrain. Far fewer texels to render and
  // to filter, and the shadow they hold is many times sharper. Its depth
  // still reaches the ground the shadow falls on, however high the aircraft is.
  function fitShadow(root) {
    const camera = sun.shadow.camera, centre = new THREE.Vector3(), corner = new THREE.Vector3();
    root.updateMatrixWorld(true); root.getWorldPosition(centre);
    let radius = 0;
    root.traverse(object => {
      if (!object.isMesh || !object.castShadow) return;
      const { min, max } = object.geometry.boundingBox ?? (object.geometry.computeBoundingBox(), object.geometry.boundingBox);
      for (let k = 0; k < 8; k++) radius = Math.max(radius, corner.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z).applyMatrix4(object.matrixWorld).distanceTo(centre));
    });
    const half = Math.ceil(radius * SHADOW_ROOM + 2);
    camera.left = camera.bottom = -half; camera.right = camera.top = half; camera.updateProjectionMatrix();
    // The same normal offset, in texels, as the old 1,800 m frame had.
    sun.shadow.normalBias = SHADOW_NORMAL_BIAS * 2 * half / SHADOW_MAP;
    return half;
  }
  const { meshes: terrainMeshes, blocks: terrainBlocks } = terrain(scene), tiles = tileWorker(workers?.tiles);
  const shore = shoreHeights(terrainMeshes.map(m => m.userData));
  shareCoarse(terrainBlocks);
  const lake = makeLake(sunDirection, waterGeometry(terrainMeshes.map(m => m.userData)), shore); lake.name = 'lake'; scene.add(lake);
  // The Vérane, running down Val Verdance into Lac Vérane; its water shares the lake's sun, sky and clock.
  scene.add(buildRiver(lake.material.uniforms));
  // The outer valleys' rivers: the Vauclair, and La Calotte's meltwater over its outwash gravel (valley-rivers.js).
  scene.add(buildValleyRivers(lake.material.uniforms));
  // Waterfalls off the valley's walls, streams across its floor, and Lac Vérane's jetties.
  // (The waterfalls are found a little at a time, after load: see update.)
  const falls = buildWaterfalls(lake.material.uniforms); scene.add(falls); scene.add(buildJetties());
  // Argent 2000, the ski resort in the cirque behind Mont Argent (ski.js); its chairs go round in update.
  // With workers it is built behind the main menu (see behind), like the wind farms.
  let ski = null;
  const buildSki = () => { ski = buildSkiResort(); scene.add(ski); };
  let skiReach = null, furniture = null;
  // Paragliders off the slopes, balloons down Val Verdance and skiers on the pistes (alpine-life.js).
  const life = buildAlpineLife(); scene.add(life);
  // Paddle steamers on the lakes and ferries to the islands, pier to pier on their timetables (steamers.js).
  const steamers = buildSteamers(); scene.add(steamers);
  // The lake mirrors the world: drawn again from the mirrored camera just before the water itself draws.
  const reflection = createWaterReflection(renderer, scene, WATER_LEVEL);
  lake.material.uniforms.reflectionMap = { value: reflection.texture }; lake.material.uniforms.reflectionMatrix = { value: reflection.matrix };
  lake.onBeforeRender = (r, s, camera) => { if (lake.material.defines.WATER_REFLECTION) reflection.render(camera, lake); };
  const forest = buildForest(scene, workers?.atlas), forestMeshes = forest.meshes, outerStands = new Map();
  // The forest grows in a worker while the rest of the world is built and the first
  // frames draw; its stands join hidden, and the next update() sets their detail and shows them.
  plantForestAsync(workers?.forest, (stands, now) => {
    const added = forest.addStands(stands);
    if (now) return; // planted before setQuality and updateDetail below, which see to them
    for (const mesh of added) { mesh.visible = false; thinStand(mesh, density()); }
    lastLodX = lastLodZ = Infinity;
  });
  // The mirror leaves out the thousands of tree instances: too costly to draw twice, too small to miss in a reflection.
  reflection.skip(() => forestMeshes, () => [...outerStands.values()]);
  // Pavement that can get wet: the fields' runways, aprons and markings, and the roads (built with the villages).
  const wet = { wetness: { value: 0 }, wetSky: { value: scene.fog.color } }, wettable = [];
  // With workers (a browser), every field but Alpine Field is built behind the main menu too (see behind).
  const fieldsLater = workers ? [] : null;
  const runwayLights = createGlowMaterial(), fields = airports(scene, runwayLights, m => wettable.push(...[m.runway, m.concrete, m.stripe].map(x => makeWettable(x, wet))), fieldsLater), airfield = fields[0];
  // The villages, farms, hamlets, Calmeterre and the landmarks are built behind the
  // main menu, which draws only its hangar: one a frame from the first update(), or
  // all at once by finish() (main.js calls it before any flight). In this order, so
  // the villages draw the same numbers from the sequences as they always did.
  let built = null, city = null;
  const behind = [
    // Argent 2000 and the wind farms: out of the menu's sight, and about a third of the world's start-up.
    ...(workers ? [buildSki, () => { turbines = buildWindFarms(scene); }] : []),
    // Each field, then a detail pass at once, which hides it if it is beyond AIRPORT_DRAWN.
    ...(fieldsLater ?? []).map(build => () => { build(); lastLodX = Infinity; }),
    () => {
      buildVillages(scene);
      const roadSurface = scene.getObjectByName('roads')?.material;
      if (roadSurface) { const road = makeWettable(roadSurface, wet); wettable.push(road); setWet([road], quality !== 'low'); }
    },
    () => buildFarmsteads(scene),
    () => buildHamlets(scene),
    // The shore hamlets by Lac Serein: the kit's houses on the shore nearest Port Serein and Bellarive.
    () => scene.add(buildHouses('shore hamlets', shoreHamlets().flatMap(h => h.houses), houseMaterials())),
    // Aurin's harbour quarter and seafront (aurin.js): the kit's houses and hotels, then the promenade, square and lamps.
    () => { const plan = aurinPlan((x, z) => onRoad(x, z)); scene.add(buildHouses('aurin', plan.houses, houseMaterials())); buildAurin(scene, { plan, plant: trees => stand(forest.geometries, forest.material, trees) }); },
    // Port Serein's town (port-serein.js): the kit's flats and hotels, then the avenues, station square, lakefront and lamps.
    () => { const plan = portSereinPlan((x, z) => onRoad(x, z) || nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z)); scene.add(buildHouses('port serein', plan.houses, houseMaterials())); buildPortSerein(scene, { plan, plant: trees => stand(forest.geometries, forest.material, trees) }); },
    // Calmeterre-Aéroport (airport-town.js): the kit's flats and hotels, then the avenues, station square and lamps.
    () => { const plan = airportTownPlan((x, z) => onRoad(x, z) || onLandmark(x, z) || nearAirport(x, z, onAirfield) || nearSite(x, z, onAirfield)); scene.add(buildHouses('airport town', plan.houses, houseMaterials())); buildAirportTown(scene, { plan, plant: trees => stand(forest.geometries, forest.material, trees) }); },
    // Verdance's town (verdance.js): the kit's chalet blocks and hotels, then the avenues, their bridges, the station square and lamps.
    () => { const plan = verdancePlan((x, z) => onRoad(x, z) || nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z), inRiver); scene.add(buildHouses('verdance', plan.houses, houseMaterials())); buildVerdance(scene, { plan, plant: trees => stand(forest.geometries, forest.material, trees) }); },
    // Bellarive's town (bellarive.js): the kit's flats and hotels, then the avenues, lakefront and lamps.
    () => { const plan = bellarivePlan((x, z) => onRoad(x, z) || nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z)); scene.add(buildHouses('bellarive', plan.houses, houseMaterials())); buildBellarive(scene, { plan, plant: trees => stand(forest.geometries, forest.material, trees) }); },
    // Saint-Aubry's town (saint-aubry.js): the kit's flats and hotels, then the avenues, station square, terrace and lamps.
    () => { const plan = saintAubryPlan((x, z) => onRoad(x, z) || nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z)); scene.add(buildHouses('saint aubry', plan.houses, houseMaterials())); buildSaintAubry(scene, { plan, plant: trees => stand(forest.geometries, forest.material, trees) }); },
    // The kit's towns (towns.js: Sorre-Bas, Beaurive, Saules): the house kit's blocks and hotels, then each town's avenues, bridges, square, front and lamps.
    () => { for (const { spec, plan } of townPlans((x, z) => onRoad(x, z) || nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z), inRiver)) { scene.add(buildHouses(spec.key, plan.houses, houseMaterials())); buildTown(scene, spec.key, plan, { plant: trees => stand(forest.geometries, forest.material, trees) }); } },
    // Vauclair's resort (vauclair.js): the kit's chalets and hotels, then the square, boulevard, lanes and lamps.
    () => { const plan = vauclairPlan((x, z) => onRoad(x, z) || nearChurch(x, z) || onSquare(x, z) || onLandmark(x, z)); scene.add(buildHouses('vauclair', plan.houses, houseMaterials())); buildVauclair(scene, { plan, plant: trees => stand(forest.geometries, forest.material, trees) }); },
    // The villages' squares, with their fountains and memorials, and Lake Azure's quays.
    () => buildVillageCharacter(scene, { plant: trees => stand(forest.geometries, forest.material, trees) }),
    // Calmeterre, after everything it keeps off: the roads, the railway and the fields' ground are taken.
    () => { city = buildCity(scene, { blocked: (x, z) => onRoad(x, z) || onLandmark(x, z) || nearAirport(x, z, onAirfield) || nearSite(x, z, onAirfield), plant: trees => stand(forest.geometries, forest.material, trees) }); },
    () => { built = buildLandmarks(scene); },
    // The radio stations: VORs, NDBs and the ILS aerials (src/navaid-scenery.js).
    () => buildNavaids(scene),
    // Sea stacks off the cliffs of the Îles de Kervenn and the Mer d'Aurin (sea-stacks.js).
    () => buildSeaStacks(scene),
    () => buildGlacierLakes(scene),
  ];
  // finish() also grows the hedgerows, groves and orchards around the start, which the menu lets grow a few a frame.
  const finish = () => {
    while (behind.length) behind.shift()();
    forest.paintAtlas();
    if (!nightLights) lightTowns();
    objectShadows?.changed();
    grow(Infinity);
    // A flight never waits for the textures' worker: what it has not delivered yet is made here, as before.
    if (wantTextures && !surfaces) texturedGround(terrainMeshes[0].material, true);
  };
  let compiled = false, turbines = null;
  if (!workers) { buildSki(); turbines = buildWindFarms(scene); }
  const clouds = withSeeds(CLOUD_SEEDS, () => buildClouds(scene)), rain = createRainShafts(scene, clouds), boats = buildBoats(scene), fleet = buildFleet(scene), traffic = buildTraffic(scene), tractors = buildTractors(scene), grazing = buildHerds(scene), birds = buildBirds(scene);
  const cover = createGroundCover(scene, classifyGround, { bushGeometry: forest.geometries.broadleaf, bushMaterial: forest.material });
  const shadowMap = cloudShadowMap(), cloudShadows = {
    cloudShadowMap: { value: shadowMap.texture },
    cloudShadowFrame: { value: new THREE.Vector4(WORLD.minX, WORLD.minZ, 1 / WORLD.size, CLOUD_SHADOW.layer) },
    cloudShadowSun: { value: sunDirection },
    cloudShadowStrength: { value: CLOUD_SHADOW.strength.clear },
  };
  const cloudLighting = { cloudSun: { value: sunDirection }, cloudSunColor: { value: sun.color }, cloudLight: { value: new THREE.Vector3() } };
  lightClouds(clouds, cloudLighting);
  // Balanced and High draw the clouds as lit volumes; the sprites stay for Performance.
  // They stop at the ground, so the mountains stand in front of and through them.
  const volumes = createVolumetricClouds(scene, clouds, { sunDirection, sunColor: sun.color, bounds: WORLD, worker: workers?.clouds, ground: () => synthesiseCloudGround(groundHeight, WORLD) });
  // The deck's cells shade the ground too; the shadow map keeps the single clouds the deck does not stand in for.
  Object.assign(cloudShadows, volumes.shadow);
  // The mountains shade the valleys: worked out on the GPU from the clouds' height map, whenever the sun moves.
  const terrainShadows = createTerrainShadows(renderer);
  Object.assign(cloudShadows, terrainShadows.uniforms);
  // Houses and trees cast shadows too: a sun's-eye depth map, drawn again only when the camera or the sun has moved.
  const objectShadows = createObjectShadows(renderer, scene);
  Object.assign(cloudShadows, objectShadows.uniforms);
  // And the sky's light reaches into the valleys less than onto the crests: worked out once from the height map.
  const terrainOcclusion = createTerrainOcclusion(renderer);
  Object.assign(cloudShadows, terrainOcclusion.uniforms);
  const drawShadows = () => { if (quality !== 'low') shadowMap.draw(clouds.filter(cloud => !volumes.takesOver(cloud))); };
  const terrainMaterial = terrainMeshes[0].material;
  shadeByClouds(terrainMaterial, cloudShadows, 'vAlpinePosition');
  // Trees are instanced, so their world position includes the instance matrix.
  forest.material.onBeforeCompile = shader => {
    speciesShader(shader);
    shader.vertexShader = 'varying vec3 vCloudWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 cloudWorld = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        cloudWorld = instanceMatrix * cloudWorld;
      #endif
      vCloudWorld = (modelMatrix * cloudWorld).xyz;`);
    shader.fragmentShader = 'varying vec3 vCloudWorld;\n' + shader.fragmentShader;
  };
  shadeByClouds(forest.material, cloudShadows, 'vCloudWorld');
  Object.assign(lake.material.uniforms, cloudShadows);
  const shadedByClouds = [terrainMaterial, forest.material, lake.material];
  /**
   * Before each draw of the houses' and trees' shadows: every tree stand and every building (the instanced walls and
   * roofs with facade tiles) not yet among the casters joins them; the buildings' materials learn the shadows too.
   */
  // The trees' shadows keep their crowns' cut-outs: the atlas, cell by cell as the trees pick it (trees.js), alpha-tested.
  const treeDepth = new THREE.MeshBasicMaterial({ map: forest.material.map, alphaTest: forest.material.alphaTest || .5, colorWrite: false, side: THREE.DoubleSide });
  treeDepth.onBeforeCompile = shader => {
    speciesShader(shader);
    // The crown card's edge-on fade needs the normal, which a depth pass has not got: every card casts whole.
    shader.fragmentShader = shader.fragmentShader.replace(/if \(vTreeTop > \.5\) diffuseColor\.a \*= [^;]*;/, '');
  };
  function gatherCasters() {
    const found = [];
    scene.traverse(object => {
      if (!object.isMesh || object.layers.isEnabled(CASTER_LAYER)) return;
      const building = object.isInstancedMesh && object.geometry.attributes.facade;
      if (building || object.material === forest.material) found.push(object);
    });
    for (const object of found) {
      const building = !(object.material === forest.material);
      objectShadows.cast(object, building ? null : treeDepth);
      const material = object.material;
      if (!building || shadedByClouds.includes(material) || !material.isMeshStandardMaterial) continue;
      // Each building material keeps its own program: they differ only in what their own hooks inject.
      const key = material.customProgramCacheKey() + material.uuid, previous = material.onBeforeCompile;
      material.onBeforeCompile = (shader, r) => { previous?.call(material, shader, r); worldPositionShader(shader); };
      shadeByClouds(material, cloudShadows, 'vCloudWorld', key);
      material.defines ??= {};
      if (quality !== 'low') material.defines.CLOUD_SHADOWS = 1;
      material.needsUpdate = true;
      shadedByClouds.push(material);
    }
  }
  const landmarks = LANDMARKS.map(({ name, type, region, x, z, y }) => ({ name, type, region, position: new THREE.Vector3(x, y ?? Math.max(WATER_LEVEL, groundHeight(x, z)), z) }));
  // The towns' lights seen from afar (night-lights.js), gathered once everything is built.
  let nightLights = null;
  function lightTowns() {
    const walls = [];
    scene.traverse(o => { if (o.isInstancedMesh && o.material?.userData?.windows && o.geometry.attributes.facade) walls.push(o); });
    const windows = buildingLights(walls), near = litPlaces(windows.positions);
    const streets = streetLights(chartRoads().roads.map(r => r.points), near, surfaceHeight);
    // Argent 2000's floodlit runs and lift stations light up with the towns (ski.js).
    const pistes = ski?.userData.lights ?? { positions: [], tints: [], sizes: [] };
    nightLights = createNightLights(scene, { positions: [...windows.positions, ...streets.positions, ...pistes.positions], tints: [...windows.tints, ...streets.tints, ...pistes.tints], sizes: [...windows.sizes, ...streets.sizes, ...pistes.sizes] }, LIT);
    nightLights.update();
  }
  // The lens flare's glow and ghosts; off where the bloom (bloom.js) gives the sun its glare instead.
  let lensFlare = true;
  /** Whether the sun draws its lens flare. */
  function setLensFlare(on) { lensFlare = Boolean(on); sunFlare.setEnabled(lensFlare && quality !== 'low' && (skyState?.sunUp ?? 1) > .05); }
  let weather = 'clear', quality = 'high', hours = null, environmentKey = null, skyState = null;
  const base = { sunColor: new THREE.Color(), sunIntensity: 0, hemiIntensity: 0, hemiColor: new THREE.Color(), ground: new THREE.Color(), environment: .7,
    fog: new THREE.Color(), glow: 0, goldenLit: 0, seaState: SEA.state.clear, water: new THREE.Color(), waterSky: new THREE.Color(), cloud: new THREE.Color(), shadow: 0, alpenglow: 0, flare: 'clear', hours: PRESET_HOURS.clear };
  const nightSky = createNightSky(scene);
  let lastLodX = Infinity, lastLodZ = Infinity;
  function setWeather(preset = 'clear') {
    weather = preset;
    const golden = preset === 'golden' || preset === 'sunset', overcast = preset === 'overcast' || preset === 'cloudy';
    // The weather's own light, as it looks by day; applyTime() turns it into the hour's (sun, twilight or moonlit night).
    skyUniforms.turbidity.value = golden ? 6.3 : overcast ? 8 : 3.2;
    skyUniforms.rayleigh.value = golden ? 2.8 : overcast ? .55 : 1.65;
    base.sunColor.set(golden ? 0xffc583 : overcast ? 0xdce4e5 : 0xfff1d9); base.sunIntensity = overcast ? 1.0 : golden ? 3.0 : 3.25;
    base.hemiIntensity = overcast ? 1.95 : golden ? 1.25 : 1.55; base.hemiColor.set(golden ? 0xc4d5e8 : 0xc9e7ff);
    base.ground.set(golden ? 0x4a3f2c : overcast ? 0x3a4136 : 0x3d4630);
    base.environment = overcast ? .8 : golden ? .75 : .7;
    base.fog.set(golden ? 0xd5b3a1 : overcast ? 0xb5c4c8 : 0xb8d3dd); scene.fog.density = overcast ? .000077 : golden ? .000053 : .000043;
    base.glow = GLOW_INTENSITY[golden ? 'golden' : overcast ? 'overcast' : 'clear'];
    base.water.set(golden ? 0x22737a : overcast ? 0x347881 : 0x127d89);
    base.seaState = SEA.state[golden ? 'golden' : overcast ? 'overcast' : 'clear'];
    base.waterSky.set(golden ? 0xd3bba6 : overcast ? 0xaebdc2 : 0xa8cddd);
    base.cloud.set(overcast ? 0xabb7bc : golden ? 0xffe1bd : 0xffffff);
    base.shadow = CLOUD_SHADOW.strength[golden ? 'golden' : overcast ? 'overcast' : 'clear'];
    base.alpenglow = overcast ? 0 : 1;
    base.flare = golden ? 'golden' : overcast ? 'overcast' : 'clear';
    base.hours = PRESET_HOURS[golden ? 'golden' : overcast ? 'overcast' : 'clear'];
    for (const cloud of clouds) {
      cloud.material.opacity = overcast ? 1 : .86;
      const kind = cloudKind(cloud.userData.index, golden ? 'golden' : overcast ? 'overcast' : 'clear');
      cloud.material.map = clouds.textures[kind]; cloud.userData.kind = kind; cloud.scale.y = cloud.userData.size * CLOUD_SHAPES[kind];
    }
    rain.setWeather(golden ? 'golden' : overcast ? 'overcast' : 'clear');
    wet.wetness.value = WETNESS[golden ? 'golden' : overcast ? 'overcast' : 'clear'];
    terrainWeather.alpineSnow.value = FRESH_SNOW[golden ? 'golden' : overcast ? 'overcast' : 'clear'];
    const light = CLOUD_LIGHT[golden ? 'golden' : overcast ? 'overcast' : 'clear']; cloudLighting.cloudLight.value.set(light.under, light.side, light.rim);
    // The towns light up at the golden hour: window panes and lamps (lighting.js).
    base.goldenLit = golden ? 1 : 0;
    volumes.setWeather(golden ? 'golden' : overcast ? 'overcast' : 'clear');
    drawShadows();
    applyTime();
  }
  /**
   * The hour's light over the weather's: the sun where the hour puts it, warm and low near sunrise and sunset, the sky
   * light fading through twilight, and at night the full moon lighting the world blue over a sky of stars. `hours`
   * null shows the weather preset's own hour.
   */
  function applyTime() {
    const t = skyState = timeOfDay(hours ?? base.hours);
    const moonlit = t.sunElevation < -2;
    // One light for the world: the sun by day, the moon by night (the sky itself still follows the real sun).
    skyUniforms.sunPosition.value.copy(t.sun);
    sunDirection.copy(moonlit ? t.moon : t.sun);
    if (moonlit && sunDirection.y < .08) { sunDirection.y = .08; sunDirection.normalize(); }
    const moonUp = THREE.MathUtils.smoothstep(t.moonElevation, -2, 8);
    sun.color.copy(base.sunColor).lerp(LOW_SUN, t.low * (base.alpenglow ? .75 : .35));
    sun.intensity = base.sunIntensity * t.sunUp;
    if (moonlit) { sun.color.set(MOON.color); sun.intensity = MOONLIGHT * t.night * moonUp * (base.alpenglow ? 1 : .35); }
    hemi.intensity = base.hemiIntensity * Math.max(t.day, .002) + NIGHT_FILL * t.night;
    hemi.color.copy(NIGHT_HEMI).lerp(base.hemiColor, t.day);
    environmentGround.material.color.copy(base.ground).multiplyScalar(.08 + .92 * t.day);
    environmentIntensity = base.environment * (.15 + .85 * t.day);
    // The haze: the weather's by day, warmed and dimmed through dusk, deep blue at night.
    scene.fog.color.copy(base.fog).lerp(DUSK_FOG, t.low * (1 - t.night) * (base.alpenglow ? .5 : .2)).multiplyScalar(.12 + .88 * t.day).lerp(NIGHT_FOG, t.night * .9);
    scene.background.copy(scene.fog.color);
    lake.material.uniforms.sunDirection.value.copy(sunDirection); lake.material.uniforms.sunColor.value.copy(sun.color).multiplyScalar(moonlit ? .5 : 1);
    lake.material.uniforms.seaState.value = base.seaState;
    lake.material.uniforms.waterColor.value.copy(base.water).multiplyScalar(.1 + .9 * t.day); lake.material.uniforms.waterLight.value = .06 + .94 * t.day;
    lake.material.uniforms.skyColor.value.copy(scene.fog.color).lerp(base.waterSky, t.day * (1 - t.low * .5));
    sunFlare.setWeather(base.flare, sun.color);
    sunFlare.setEnabled(lensFlare && quality !== 'low' && t.sunUp > .05);
    // Runway and approach lights read brighter as the light goes.
    runwayLights.uniforms.intensity.value = base.glow + (NIGHT_GLOW - base.glow) * (1 - t.day * (1 - t.low * .4));
    for (const cloud of clouds) cloud.material.color.copy(base.cloud).multiplyScalar(.06 + .94 * t.day).lerp(sun.color, moonlit ? 0 : t.low * .3);
    volumes.setDaylight(moonlit ? MOONLIGHT * t.night * moonUp * .3 : t.sunUp, .05 + .95 * t.day);
    // Windows, lamps and street lights come on as the sun goes down (the golden preset keeps its lit towns).
    setLit(Math.max(hours === null ? base.goldenLit : 0, 1 - THREE.MathUtils.smoothstep(t.sunElevation, -3, 8)));
    // The airports' glazing and floodlit aprons with them (airport-night.js).
    setAirportNight(Math.max(hours === null ? base.goldenLit : 0, 1 - THREE.MathUtils.smoothstep(t.sunElevation, -3, 8)));
    nightLights?.update();
    terrainWeather.alpineGlow.value = base.alpenglow * t.glow; terrainWeather.alpineSun.value.copy(t.sun);
    cloudShadows.cloudShadowStrength.value = base.shadow * (moonlit ? .5 * t.night * moonUp : t.sunUp);
    // The aircraft's sky reflection follows only a real change of light.
    const key = Math.round(t.day * 8) + Math.round(t.low * 4) * 10 + Math.round(t.night * 4) * 100;
    if (key !== environmentKey) { environmentKey = key; refreshEnvironment(); }
  }
  /** The hour (0–24) the world shows, or null for the weather preset's own. */
  function setTime(value = null) {
    hours = value === null || value === undefined || !Number.isFinite(Number(value)) ? null : ((Number(value) % 24) + 24) % 24;
    applyTime();
  }
  const density = () => quality === 'low' ? .30 : quality === 'medium' ? .50 : 1;
  let wantTextures = false;
  function setQuality(value = 'high') {
    quality = value;
    cover?.setQuality(value);
    forestMeshes.forEach(mesh => thinStand(mesh, density()));
    outerStands.forEach(mesh => { if (mesh) thinStand(mesh, density()); });
    const counts = CLOUD_COUNT[value] ?? CLOUD_COUNT.high;
    clouds.forEach(cloud => { cloud.userData.enabled = cloud.userData.rank < counts[cloud.userData.tier]; });
    // Rain falls only from the clouds this quality draws; Performance draws none.
    rain.setEnabled(value !== 'low');
    volumes.setQuality(value);
    terrainShadows.setEnabled(value !== 'low');
    objectShadows.setEnabled(value !== 'low');
    terrainOcclusion.setEnabled(value !== 'low');
    // Real reflections on Balanced and High; Performance keeps the sky-tinted water.
    reflection.setQuality(value);
    if (Boolean(lake.material.defines.WATER_REFLECTION) !== reflection.enabled) { if (reflection.enabled) lake.material.defines.WATER_REFLECTION = 1; else delete lake.material.defines.WATER_REFLECTION; lake.material.needsUpdate = true; }
    // Real ground textures on Balanced and High; Performance keeps the flat shading. They are synthesised on the
    // first frame that still wants them, so a Performance start (set right after this world's own High) never pays.
    wantTextures = value !== 'low';
    if (!wantTextures || surfaces) texturedGround(terrainMeshes[0].material, wantTextures);
    setWet(wettable, value !== 'low');
    // Shadows only under the clouds this quality draws; Performance has none.
    const shaded = value !== 'low';
    drawShadows();
    for (const { material } of clouds) if (Boolean(material.defines?.CLOUD_LIGHT) !== shaded) {
      material.defines ??= {};
      if (shaded) material.defines.CLOUD_LIGHT = 1; else delete material.defines.CLOUD_LIGHT;
      material.needsUpdate = true;
    }
    for (const material of shadedByClouds) if (Boolean(material.defines?.CLOUD_SHADOWS) !== shaded) {
      material.defines ??= {};
      if (shaded) material.defines.CLOUD_SHADOWS = 1; else delete material.defines.CLOUD_SHADOWS;
      material.needsUpdate = true;
    }
    // Performance paints the fields and woods plain: no furrows, uneven growth, gaps in the hedges or single crowns.
    const farmDetail = value !== 'low';
    if (Boolean(terrainMaterial.defines?.FARMLAND_DETAIL) !== farmDetail) {
      terrainMaterial.defines ??= {};
      if (farmDetail) terrainMaterial.defines.FARMLAND_DETAIL = 1; else delete terrainMaterial.defines.FARMLAND_DETAIL;
      terrainMaterial.needsUpdate = true;
    }
    sun.castShadow = value === 'high';
    sunFlare.setEnabled(lensFlare && value !== 'low' && (skyState?.sunUp ?? 1) > .05);
    // The shoreline depth costs a few dozen ALU ops per water pixel; low quality keeps a flat depth.
    const shore = value !== 'low';
    if (Boolean(lake.material.defines.ALPINE_SHORE) !== shore) { if (shore) lake.material.defines.ALPINE_SHORE = 1; else delete lake.material.defines.ALPINE_SHORE; lake.material.needsUpdate = true; }
    lastLodX = Infinity; lastLodZ = Infinity;
  }
  // Terrain detail, forest cells and clouds follow the camera; all are re-chosen
  // only after it has moved 500 m, so a frame pays nothing for them otherwise.
  // Full terrain tiles and outer forest cells it newly needs are queued and built
  // a few milliseconds' worth per frame, nearest first (see grow).
  const pendingTiles = [], pendingStands = [], plantings = new Map(), half = WORLD.tileSize / 2;
  let waterChanged = false;
  const edgeDistance = (position, x, z) => Math.hypot(Math.max(0, Math.abs(position.x - x) - half), Math.max(0, Math.abs(position.z - z) - half));
  function tileStep(mesh) {
    const lod = TERRAIN_LOD[quality] ?? TERRAIN_LOD.high, step = lod.find(([range]) => mesh.userData.distance < range)[1];
    if (mesh.userData.full && mesh.geometry.index !== FULL_INDICES[step]) mesh.geometry.setIndex(FULL_INDICES[step]);
  }
  function showBlocks() {
    for (const block of terrainBlocks) {
      const split = block.userData.members.some(m => m.userData.full);
      block.visible = !split;
      for (const m of block.userData.members) m.visible = split;
    }
  }
  // Each layer keys its cells after the one before, in the one map of planted stands.
  const LAYERS = [
    { size: WORLD.tileSize, cells: WORLD.tiles, offset: 0, wanted: outerCell, plant: plantCell, far: FOREST_FAR, lag: FULL_LAG, lead: FULL_LEAD, range: () => FOREST_RANGE[quality] ?? FOREST_RANGE.high },
    { size: HEDGE_CELL, cells: HEDGE_CELLS, offset: WORLD.tiles ** 2, wanted: () => true, plant: plantHedgerows, far: HEDGE_FAR, lag: HEDGE_CELL, lead: HEDGE_CELL / 4, range: () => HEDGE_RANGE[quality] ?? HEDGE_RANGE.high },
    { size: GROVE_CELL, cells: GROVE_CELLS, offset: WORLD.tiles ** 2 + HEDGE_CELLS ** 2, wanted: () => true, plant: plantGroves, thin: true, far: GROVE_FAR, lag: GROVE_CELL, lead: GROVE_CELL / 4, range: () => GROVE_RANGE[quality] ?? GROVE_RANGE.high },
    { size: GROVE_CELL, cells: GROVE_CELLS, offset: WORLD.tiles ** 2 + HEDGE_CELLS ** 2 + GROVE_CELLS ** 2, wanted: () => true, plant: plantOrchards, thin: true, far: ORCHARD_FAR, lag: GROVE_CELL, lead: GROVE_CELL / 4, range: () => ORCHARD_RANGE[quality] ?? ORCHARD_RANGE.high },
  ];
  LAYERS.forEach((layer, index) => { layer.index = index; });
  // With a worker the stands are planted there (stand-worker.js), and only placed here.
  const standsOut = standWorker(workers?.stands, () => { lastLodX = Infinity; });
  function updateDetail(position) {
    for (const field of fields) if (field.group) airportDetail(field, position);
    const forestRange = FOREST_RANGE[quality] ?? FOREST_RANGE.high, full = FULL_RANGE[quality] ?? FULL_RANGE.high;
    pendingTiles.length = 0;
    for (const mesh of terrainMeshes) {
      const c = mesh.userData.center, distance = mesh.userData.distance = edgeDistance(position, c.x, c.y);
      if (distance > full + FULL_LAG) { softenTile(mesh); mesh.userData.building = null; mesh.userData.requested = false; }
      else if (!mesh.userData.full && distance < full + FULL_LEAD) pendingTiles.push(mesh);
      tileStep(mesh);
    }
    showBlocks();
    for (const mesh of forestMeshes) {
      const sphere = mesh.boundingSphere, distance = Math.hypot(position.x - sphere.center.x, position.z - sphere.center.z) - sphere.radius;
      mesh.visible = distance < forestRange;
      standDetail(mesh, distance);
    }
    pendingStands.length = 0;
    // The planted layers: the outer forest a tile at a time, then the hedgerows and groves in smaller cells.
    const cellDistance = (i, j, size) => Math.hypot(Math.max(0, Math.abs(position.x - WORLD.minX - (i + .5) * size) - size / 2), Math.max(0, Math.abs(position.z - WORLD.minZ - (j + .5) * size) - size / 2));
    const visit = (i, j, layer) => {
      const key = layer.offset + j * layer.cells + i, mesh = outerStands.get(key), range = layer.range(), distance = cellDistance(i, j, layer.size);
      if (mesh !== undefined && distance > range + layer.lag) {
        if (mesh) { scene.remove(mesh); mesh.dispose(); mesh.children.forEach(child => child.dispose()); }
        outerStands.delete(key);
      } else if (mesh === undefined && distance < range + layer.lead) pendingStands.push({ i, j, key, distance, layer, planting: plantings.get(key) });
      else if (mesh) { mesh.visible = distance < range; standDetail(mesh, distance, layer.far); if (layer.thin) thinStand(mesh, density() * thinning(distance, range)); }
    };
    for (const layer of LAYERS) for (let j = 0; j < layer.cells; j++) for (let i = 0; i < layer.cells; i++) if (layer.wanted(i, j)) visit(i, j, layer);
    // A cell half planted and no longer wanted starts again next time.
    for (const key of plantings.keys()) if (!pendingStands.some(p => p.key === key)) plantings.delete(key);
    for (const cloud of clouds) cloud.visible = cloud.userData.enabled && Math.hypot(position.x - cloud.position.x, position.z - cloud.position.z) < CLOUD_RANGE;
    // Nearest last, so they are popped first.
    pendingTiles.sort((a, b) => b.userData.distance - a.userData.distance);
    pendingStands.sort((a, b) => b.distance - a.distance);
    lastLodX = position.x; lastLodZ = position.z;
  }
  function finishTile(mesh) {
    tileStep(mesh); showBlocks();
    if (!mesh.userData.shore) { mesh.userData.shore = true; shore.write(mesh.userData.tx, mesh.userData.tz, mesh.userData.full); }
    if (mesh.userData.wetChanged) { mesh.userData.wetChanged = false; waterChanged = true; }
  }
  // Build what updateDetail queued: tiles the camera is over (within URGENT) at
  // once; the rest in the tile worker, or within `budget` milliseconds a frame without one.
  function grow(budget = 4) {
    const start = performance.now();
    for (const [mesh, geometry] of tiles?.take() ?? []) {
      const wanted = mesh.userData.requested && !mesh.userData.full;
      mesh.userData.requested = false;
      if (!wanted) geometry?.dispose();
      else if (geometry) { fullTile(mesh, geometry); finishTile(mesh); }
      else pendingTiles.unshift(mesh);
    }
    while (pendingTiles.length) {
      const mesh = pendingTiles.at(-1), urgent = mesh.userData.distance < URGENT;
      if (!urgent && tiles?.working) { mesh.userData.requested = true; tiles.request(mesh); pendingTiles.pop(); continue; }
      if (!sharpenTile(mesh, urgent ? Infinity : start + budget)) break;
      pendingTiles.pop(); finishTile(mesh);
    }
    // At most once per tile in a session: a tile softened and sharpened again finds no new cells.
    if (waterChanged) { waterChanged = false; lake.geometry.dispose(); lake.geometry = waterGeometry(terrainMeshes.map(m => m.userData)); }
    // The worker's stands are placed as they come, unless planted here meanwhile. Without a
    // budget (finish()), the stands still out are planted here, so a flight starts with them all.
    for (const [next, trees] of standsOut?.take() ?? []) if (outerStands.get(next.key) === undefined) placeStand(next, trees);
    if (budget === Infinity && standsOut) pendingStands.push(...standsOut.reclaim().filter(next => outerStands.get(next.key) === undefined));
    while (pendingStands.length && performance.now() - start < budget) {
      const next = pendingStands.at(-1);
      if (budget !== Infinity && standsOut?.working && !next.planting) { standsOut.request(next); pendingStands.pop(); continue; }
      if (!next.planting) plantings.set(next.key, next.planting = next.layer.plant(next.i, next.j));
      let step;
      while (!(step = next.planting.next()).done && performance.now() - start < budget);
      if (!step.done) break;
      pendingStands.pop(); plantings.delete(next.key);
      placeStand(next, step.value);
    }
  }
  function placeStand({ key, distance, layer }, trees) {
    const mesh = trees.length ? stand(forest.geometries, forest.material, trees) : null;
    if (mesh) {
      thinStand(mesh, density() * (layer.thin ? thinning(distance, layer.range()) : 1)); standDetail(mesh, distance, layer.far);
      mesh.visible = distance < layer.range();
      scene.add(mesh);
    }
    outerStands.set(key, mesh);
  }
  function update(dt, time, position, wind = CALM_SOCK) {
    if (wantTextures && !surfaces && !synthesising()) texturedGround(terrainMeshes[0].material, true);
    lake.material.uniforms.time.value = time * .48;
    if (position) {
      sun.target.position.copy(position); sun.position.copy(position).addScaledVector(sunDirection, 7000);
      sunFlare.update(position, sunDirection, renderer.getDrawingBufferSize(viewSize).y);
      runwayLights.uniforms.time.value = time; runwayLights.uniforms.viewHeight.value = viewSize.y; runwayLights.uniforms.haze.value = scene.fog.density;
      if (Math.hypot(position.x - lastLodX, position.z - lastLodZ) > 500) updateDetail(position);
      if (pendingTiles.length || pendingStands.length || tiles?.waiting || standsOut?.waiting) grow();
    }
    clouds.forEach((cloud, i) => { cloud.position.x = cloud.userData.baseX + Math.sin(time * .007 + i) * 85; });
    rain.update(time);
    terrainShadows.update(sunDirection, volumes.groundTexture, WORLD);
    terrainOcclusion.update(volumes.groundTexture, WORLD);
    if (position) objectShadows.update(position, sunDirection, time, gatherCasters);
    if (skyState) nightSky.update(skyState, time, renderer.getPixelRatio());
    // Seen from above the cloud bases, the rain hangs beneath the clouds: drawn first, so they cover its tops.
    rain.mesh.renderOrder = position && position.y > RAIN_UNDER_CLOUDS ? -3 : 1;
    volumes.update(time);
    boats.forEach((boat, i) => { boat.rotation.z = Math.sin(time * .72 + i) * .018; boat.position.y = 11 + Math.sin(time * .9 + i) * .12; });
    fleet.update(time, 2, position);
    traffic.update(time, 1.5, position);
    tractors.update(time, position);
    falls.userData.update(1.5);
    // The lifts' chairs are posed only within 4 km of the resort's extent; further off a chair is under half a pixel.
    // (Measured once the first update has put every chair on its cable.)
    if (!ski) { /* built behind the menu */ } else if (!skiReach) { ski.userData.update(time); skiReach = new THREE.Box3().setFromObject(ski).getBoundingSphere(new THREE.Sphere()); }
    else if (!position || position.distanceTo(skiReach.center) < skiReach.radius + 4000) ski.userData.update(time);
    life.userData.update(time);
    steamers.userData.update(time);
    turbines?.update(time);
    if (position) { grazing.update(position); birds.update(time, position); cover.update(position); }
    fields.forEach((field, i) => { if (field.windsock) updateWindsock(field.windsock, wind, i); });
    for (const field of fields) field.animate?.(time);
    if (position) updatePilotLighting(position);
    built?.update(time);
    city?.update(time);
    if (behind.length) behind.shift()();
    // Once all of it is built, browsers that compile shaders in parallel compile its shaders in the
    // background, so leaving the menu does not stall on them; a fresh camera sees every light.
    else if (!compiled) { compiled = true; if (!nightLights) lightTowns(); if (renderer.extensions.has('KHR_parallel_shader_compile')) renderer.compileAsync(scene, new THREE.PerspectiveCamera()).catch(() => {}); }
    // Street furniture near the eye only (instance-range.js), once every town is built.
    if (!behind.length && position) { furniture ??= rangedInstances(streetFurniture(scene)); furniture.update(position); }
  }
  setWeather('clear');
  setQuality('high');
  updateDetail(new THREE.Vector3(0, 0, 1900));
  // In a browser the main menu opens first and draws none of this: it grows a little each
  // frame until finish() builds the rest before any flight. Elsewhere it is built now.
  if (!workers) grow(Infinity);
  return { heightAt: surfaceHeight, update, finish, setWeather, setTime, getTime: () => skyState, setQuality, setLensFlare, terrainShadows, objectShadows, terrainOcclusion, reflectSky, fitShadow, landmarks, airport: airfield, airports: fields,
    bounds: WORLD, regions: REGIONS, regionAt, clouds };
}
