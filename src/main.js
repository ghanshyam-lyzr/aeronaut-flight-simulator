import './style.css';
import './world-map.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/barlow-condensed/400.css';
import '@fontsource/barlow-condensed/500.css';
import * as THREE from 'three';
import { createIcons, Clapperboard, Plane, SlidersHorizontal, Maximize, Minimize, VolumeX, Volume2, MapPin, ArrowUpRight, Sun, CloudSun, Cloud, ChevronDown, ChevronUp, ChevronsUpDown, Navigation, Video, Camera, Map, Scan, Minus, Plus, CircleDot, RotateCcw, Pause, Play, Keyboard, Move, TriangleAlert, X, Check, Mountain, Compass, Wind, Menu, Maximize2, NotebookText, House, Package, Flag, PlaneLanding, LifeBuoy, RotateCw, Award, Badge, BadgeCheck, Coins, IdCard, CalendarCheck, Radio, GraduationCap, Lock, CircleCheck, RadioTower, Share2, Film, Ghost, Smile, Meh, Frown, PackageCheck, PackageX, User, Users, Siren, Briefcase, ArrowRight } from 'lucide';
import { createWorld } from './world.js';
import { worldWorkers } from './world-workers.js';
import { createDynamicResolution, softwareRenderer } from './dynamic-resolution.js';
import { runProbe, probePanel, probeStyles, runFlightProbe, flightPanel, FLIGHT_ROUTE } from './perf-probe.js';
import { createAircraft, createCockpit, nightGlow } from './aircraft.js';
import { Aerotow, createTowView } from './aerotow.js';
import { loadAircraftTheme, saveAircraftTheme } from './aircraft-theme-storage.js';
import { createAircraftThemeEditor } from './aircraft-theme-editor.js';
import { FlightController, FlightAudio, FollowFrame, hasPitchTrim, hasHeadingSelect } from './flight.js';
import { FLEET, aircraftType } from './fleet.js';
import { setPerformance } from './performance.js';
import { FlightInputs } from './controls.js';
import { loadFlights, saveFlights as storeFlights, recordFlight, flightTotals, formatFlightDate, flightOutcome, logHighlights, sketchRoute, routeSketch, routeFraming } from './flight-log.js';
import { clockText, PRESET_HOURS } from './time-of-day.js';
import { createLandingLight } from './landing-lights.js';
import { createCrashEffects } from './crash-effects.js';
import { createAirframeBreakup } from './airframe-breakup.js';
import { createCrashCamera } from './crash-camera.js';
import { rivalScheme } from './livery-schemes.js';
import { createBloom } from './bloom.js';
import { LIT } from './lighting.js';
import { browserStorage, loadSettings, saveSettings as storeSettings, resetSettings, CUSTOMIZATION_KEYS, anyDisplayHidden, toggleDisplay, flightPathShown, RESPONSE, CHASE_DISTANCE, VOLUME, percent } from './settings.js';
import { disposeObject } from './helicopter.js';
import { LandingMission, landingProfile } from './landing-mission.js';
import { runwayPoint } from './airfield.js';
import { Autopilot } from './autopilot.js';
import { createAutopilotPanel } from './autopilot-panel.js';
import { createPfd } from './pfd.js';
import { createNd } from './nd.js';
import { CloudDeck } from './imc.js';
import { Systems } from './systems.js';
import { createSystemsPanel } from './systems-panel.js';
import { Atmosphere } from './atmosphere.js';
import { createHoverDisplay } from './hover-display.js';
import { StallBehaviour } from './stall-behaviour.js';
import { createAirPanel } from './air-panel.js';
import { createThermalView } from './thermal-view.js';
import { createGlassHud } from './glass-hud.js';
import { createPhotoMode } from './photo-mode.js';
import { placeLine } from './share-card.js';
import { mapPlaces } from './navigation.js';
import { regionAt as regionOf } from './regions.js';
import { createReplayMode } from './replay-mode.js';
import { resultCardInfo, drawResultCard, resultCardFileName, resultShareText, RESULT_CARD } from './result-card.js';
import { createShareSheet } from './share-sheet.js';
import { createShowroom } from './showroom.js';
import { createMissionHub } from './mission-hub.js';
import { createDebrief, debriefData } from './debrief.js';
import { createWelcome } from './welcome.js';
import { createWhatsNew } from './whats-new.js';
import { shouldShowWhatsNew, markWhatsNewSeen } from './whats-new-data.js';
// Tablet layouts last, so they override every screen's own stylesheet.
import './tablet.css';
import { createHudTour } from './hud-tour.js';
import { tourDone, markTourDone } from './hud-tour-data.js';
import { shouldWelcome, markWelcomed } from './welcome-data.js';
import { pilotNotes } from './showroom-data.js';
import { FlightRecorder } from './flight-recorder.js';
import { nextHudMode } from './hud-ladder.js';
import { AIRPORTS, suitability, airportById } from './airports.js';
import { AirportSelection, resolveAirport, missionAvailability, describeField, headingDegrees } from './airport-selection.js';
import { region } from './regions.js';
import { createLandingGuidance } from './landing-guidance.js';
import { createGlideLights } from './glide-lights.js';
import { createTyreSmoke } from './tyre-smoke.js';
import { createContrails } from './contrails.js';
import { createWindscreenRain } from './windscreen-rain.js';
import { WETNESS } from './wet-surfaces.js';
import { CheckpointCourse, courseAvailability, formatCourseTime, RECOMMENDED_AIRCRAFT } from './checkpoint-course.js';
import { Activities } from './activities.js';
import { CrosswindPractice, PRACTICE, practiceAvailability, practiceBrief, practiceCue, crosswindAdvice } from './crosswind-practice.js';
import { StallRecovery, RECOVERY, recoveryAvailability } from './stall-recovery.js';
import { createCourseGates } from './course-gates.js';
import { MissionRun, nearestAirport, formatMissionTime } from './mission.js';
import { MISSIONS, MISSION_KINDS, missionById, missionAvailability as catalogAvailability, missionDestination } from './mission-catalog.js';
import { missionMapScene, missionNavTarget } from './mission-map.js';
import { loadCareer, saveCareer, settleMission, buyAircraft, renamePilot, careerView, formatMoney, setHome, newRatings } from './career.js';
import { careerScreenMarkup, careerLine, briefPayMarkup, resultPayView, jobsBoardMarkup, cardPayText, missionPayLine, promotionMarkup } from './career-screens.js';
import { dailyChallenge, dailyView, loadDaily, saveDaily, recordDaily } from './daily-challenge.js';
import { AirTraffic, routePhase, overheardCall, callsign, taxiRoute } from './atc.js';
import { createTaxiGuide } from './taxi-guide.js';
import { LESSONS, isLocked, nextLesson, schoolSummary, schoolCardMarkup, schoolScreenMarkup } from './flight-school.js';
import { circuitRoute, circuitPose, fieldToWorld } from './circuit-traffic.js';
import { HUB_TRAFFIC, trafficPose } from './hub-airport.js';
import { dailyCardMarkup, dailyEntryText, dailyResultView } from './daily-screens.js';
import { loadProgress, saveProgress, recordMission } from './mission-progress.js';
import { loadGhosts, saveGhosts, normalizeGhosts, recordGhost, makeGhost, ghostAt, ghostStatus, ghostLine, ghostReading, ghostBriefLine, splitText } from './ghost.js';
import { payloadFor, PayloadMonitor, payloadBriefMarkup, payloadRowView, payloadResultView, payloadPayLine } from './payload.js';
import { raceField, standings, standingsView, raceFieldBriefMarkup, racePayLine, ordinal } from './race-field.js';
import { charterBoard, charterBoardMarkup, loadCharters, saveCharters, recordCharter, isCharter, dayKey as charterDay } from './charters.js';
import { registerMissions } from './mission-catalog.js';
import { createMissionMarkers } from './mission-markers.js';
import { missionsScreenMarkup, missionBriefMarkup, missionCardView, missionResultView, missionLogMarkup, starsMarkup } from './mission-screens.js';
import { FlightPathMarker, groundVelocity, groundTrack } from './flight-path.js';
import { WIND_PRESETS, windText, sampleText, KNOT } from './wind.js';
import { adviseRunway, componentText, windReadout, readoutField, applyAdvice } from './runway-wind.js';
import { AirspeedMonitor, airspeedEnvelope, tapeLayout, AIRSPEED_LABELS, OVERSPEED_NOTICE } from './airspeed-envelope.js';
import { TerrainAlert, terrainNotice } from './terrain-alert.js';
import { AltitudeReminder, altitudeReminderNotice } from './altitude-reminder.js';
import { createAltitudeReminderUI } from './altitude-reminder-ui.js';
import { TouchdownDetector, touchdownResponse, touchdownOutputs, impulseShape } from './touchdown.js';
import { NavigationMap } from './nav-map.js';
import { ILS_APPROACHES, NAVAIDS } from './navaids.js';
import { createNavRadio } from './nav-radio.js';
import './nav-radio.css';
import { plateData, drawPlate, PLATE_SIZE } from './approach-plate.js';
import { crashDebrief } from './crash-debrief.js';
import { measure, formatMeasure, withUnit, unitLabel } from './units.js';
import { relativeWind, relativeWindText, relativeWindLabel } from './relative-wind.js';
import { landingReport, landingGrade, runwayTouchdown, runwayTouchdownText } from './landing-rate.js';
import { loadRecords, saveRecords, recordLanding } from './landing-records.js';
import { createMainMenu } from './main-menu.js';
import { CockpitShake } from './cockpit-shake.js';
import { createWorldMap } from './world-map-screen.js';
import { createMenuHangar, menuShot, MENU_SHOTS } from './menu-hangar.js';
import { rosterFilters, matchesFilter, aircraftFamily } from './fleet-filter.js';
import { airfieldFilters, matchesAirfield } from './airfield-filter.js';
import { FirstFlightCoach } from './first-flight.js';
import { navigationDestination, navigationReadout, bearingDistance, degrees, formatNM, zoomFrom, nearestZoom, FRAMINGS, FRAMING_LABELS, ZOOM_SPANS } from './navigation.js';

// Initialize before creating terrain, maps or flight controllers. A static host
// with missing/blocked WASM can still fly using the behavioral reference.
import { initNumerics, numerics } from './wasm/runtime.js';
// Loading screen: name each start-up step and fill the bar, yielding a frame so the step paints before the heavy
// synchronous work after it. A hidden tab never runs requestAnimationFrame, so a short timer also resolves.
async function loadingStep(text,percent){const p=document.getElementById('loading-step'),track=document.querySelector('.loading-track');
 if(p)p.textContent=text;if(track){track.style.setProperty('--loaded',`${percent}%`);track.setAttribute('aria-valuenow',percent);}
 await new Promise(resolve=>{let done=false;const go=()=>{if(!done){done=true;setTimeout(resolve,0);}};requestAnimationFrame(go);setTimeout(go,60);});}
await loadingStep('Starting the flight engine',25);
try { await initNumerics(); }
catch (error) { console.warn('Using JavaScript flight engine:', error); }

const icons = {Clapperboard,Plane,SlidersHorizontal,Maximize,Minimize,VolumeX,Volume2,MapPin,ArrowUpRight,Sun,CloudSun,Cloud,ChevronDown,ChevronUp,ChevronsUpDown,Navigation,Video,Camera,Map,Scan,Minus,Plus,CircleDot,RotateCcw,Pause,Play,Keyboard,Move,TriangleAlert,X,Check,Mountain,Compass,Wind,Menu,Maximize2,NotebookText,House,Package,Flag,PlaneLanding,LifeBuoy,RotateCw,Award,Badge,BadgeCheck,Coins,IdCard,CalendarCheck,Radio,GraduationCap,Lock,CircleCheck,RadioTower,Share2,Film,Ghost,Smile,Meh,Frown,PackageCheck,PackageX,User,Users,Siren,Briefcase,ArrowRight};
const refreshIcons = () => createIcons({icons,attrs:{'stroke-width':1.6}});
refreshIcons();
const $ = id => document.getElementById(id);
const worldContainer = $('world');
// Validated, migrated preferences (src/settings.js); corrupt or blocked storage falls back to defaults.
const settings = loadSettings();
// Realistic (published-class) or classic climb performance for the whole fleet (src/performance.js).
setPerformance(FLEET, settings.realisticPerformance);
let miniMap=null,chartMap=null; // Navigation maps, made once the world exists (below).
const saveSettings = () => storeSettings(settings);
// The selected field and runway (src/airport-selection.js), saved as a stable id; old or invalid settings mean Alpine Field 36.
const selection = new AirportSelection(settings.airport, settings.runway);
// The autopilot flies through the same inputs as the pilot; its panel sits on the glareshield (src/autopilot-panel.js).
const autopilot = new Autopilot();
const autopilotPanel = createAutopilotPanel({ autopilot, flight: () => flight, toast: message => toast(message),
  destination: () => { const f = selection.field; if (!f) return null; const p = runwayPoint(0, 0, f); return { x: p.x, z: p.z, name: `${f.ident ?? ''} ${f.runway ?? ''}`.trim() }; },
  runway: () => { const f = selection.field; if (!f) return null; const p = runwayPoint(0, 0, f), t = flight.type;
    return { x: p.x, z: p.z, heading: f.heading, elevation: f.elevation, length: f.runwayLength, name: `${f.ident ?? ''} ${f.runway ?? ''}`.trim(), approachSpeed: (t.landing?.speed || t.flight.rotateSpeed * 1.2) * 1.1 }; } });
document.getElementById('hud')?.append(autopilotPanel.element);
// NAV1 (src/nav-radio.js): K steps through the radio aids in range; flying a plate's approach tunes its ILS.
const navRadio = createNavRadio({ state: () => ({ x: flight.state.position.x, y: flight.state.position.y, z: flight.state.position.z, heading: flight.state.heading }), toast: message => toast(message) });
document.getElementById('hud')?.append(navRadio.element);
// The primary flight display (I): attitude, tapes, heading, ILS and flight director (src/pfd.js).
// Fuel and failures (src/systems.js): the systems card top-right, and the glide ring on the navigation display.
const systems = new Systems();
const systemsPanel = createSystemsPanel({ systems, flight: () => flight, airfields: () => AIRPORTS, groundAt: (x, z) => world.heightAt(x, z), toast: message => toast(message), autopilotOn: () => autopilot.engaged });
document.getElementById('hud')?.append(systemsPanel.element);
// The air (src/atmosphere.js): thermals under the cumulus, ridge lift, waves and rotor, low-level turbulence and shear,
// with a variometer pill under the AP strip and thermals on the ND. ?air=off flies in the old, uniform air.
const atmosphere = new Atmosphere({ groundAt: (x, z) => world.heightAt(x, z), weather: () => settings.weather,
  thermals: () => (world.clouds ?? []).filter(c => c.userData.enabled !== false).map(c => ({ x: c.position.x, z: c.position.z, base: c.position.y - c.scale.y * 0.5, width: c.scale.x, kind: c.userData.kind ?? 'cumulus' })) });
if (new URLSearchParams(location.search).get('air') === 'off') atmosphere.enabled = false;
const airPanel = createAirPanel({ atmosphere });
// How each class stalls (src/stall-behaviour.js): the warning always, buffet and wing drop in realistic performance.
const stallBehaviour = new StallBehaviour();
let lastWindshear = false;
document.getElementById('hud')?.append(airPanel.element);
const nd = createNd({ autopilot, flight: () => flight, airports: () => AIRPORTS, systems, atmosphere, groundAt: (x, z) => world.heightAt(x, z) });
const pfd = createPfd({ autopilot, flight: () => flight, runway: () => autopilot.runway, extras: [nd], systems, atmosphere, stall: stallBehaviour });
// The glass HUD (src/glass-hud.js): tapes and a systems bar in place of the classic strip (Settings → Glass HUD).
const glassHud = createGlassHud(document.getElementById('hud'), { state: () => flight.state, type: () => flight.type, family: () => aircraftFamily(flight.type), units: () => settings.units,
  agl: () => flight.state.position.y - world.heightAt(flight.state.position.x, flight.state.position.z), envelope: () => airspeedEnvelope(flight.type, flight.state.flaps, flight.state),
  reminder: () => altitudeReminder.snapshot().target ?? null, groundTrack: () => groundTrack(flight.state, flight.type), press: id => document.getElementById(id)?.click() });
document.getElementById('hud')?.append(pfd.element);
// Rotorcraft fly from the helicopter flight display in the same bezel (src/hover-display.js); I toggles either.
const hfd = createHoverDisplay({ flight: () => flight, systems, groundAt: (x, z) => world.heightAt(x, z) });
document.getElementById('hud')?.append(hfd.element);
settings.airport = selection.id; settings.runway = selection.runway;
let savedFlights = loadFlights();
let renderer;
try {
 renderer = new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
} catch {
 $('loading').innerHTML='<h1>WebGL is needed to fly.</h1><p>Enable hardware acceleration in your browser, then reload.</p>';
 throw new Error('WebGL is unavailable');
}
renderer.setSize(worldContainer.clientWidth,worldContainer.clientHeight);
// Dynamic resolution (src/dynamic-resolution.js): each quality's pixel ratio is its sharpest; while flying, frames
// over the quality's budget draw at fewer pixels until there is room again. Software WebGL keeps the full ratio.
// ?resolution=fixed keeps it off, ?resolution=dynamic turns it on even there.
const resolutionParam=new URLSearchParams(location.search).get('resolution');
const resolution=createDynamicResolution(renderer,{enabled:resolutionParam==='dynamic'||(!softwareRenderer(renderer)&&resolutionParam!=='fixed')});
const qualityRatio=q=>Math.min(devicePixelRatio,q==='high'?1.75:q==='medium'?1.2:.85);
resolution.setBase(qualityRatio(settings.quality),settings.quality);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
// Bloom (src/bloom.js): on Balanced and High the scene draws in HDR and its brightest light spills over, then tone maps.
const bloom=createBloom(renderer);
renderer.shadowMap.enabled = settings.quality !== 'low';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
worldContainer.appendChild(renderer.domElement);
const scene = new THREE.Scene();
// Instrument weather: an overcast deck for IMC approaches (src/imc.js); hidden until an IMC approach starts.
const cloudDeck = new CloudDeck(scene);
// The whiteout veils only the world: it sits right after the WebGL canvas, under every HUD layer.
renderer.domElement.after(cloudDeck.veil);
// A metre still clears the cockpit, and gives the distant lake/shore ten times
// the depth precision of a 10 cm near plane, reducing shoreline depth fighting.
const camera = new THREE.PerspectiveCamera(54,worldContainer.clientWidth/worldContainer.clientHeight,1,65000);
scene.add(camera);
await loadingStep('Shaping the valleys, lakes and forests',45);
const world = createWorld(scene,renderer,worldWorkers);
await loadingStep(`Rolling out the ${aircraftType(settings.aircraft).name}`,80);
let aircraft = createAircraft(settings.aircraft);
aircraft.paint.apply(loadAircraftTheme(settings.aircraft));
scene.add(aircraft.group);world.reflectSky(aircraft.group);world.fitShadow(aircraft.group);
// The landing light (src/landing-lights.js): on with the gear after dark, a pool of light on the runway ahead.
const landingLight=createLandingLight(scene);
// A crash shows from outside: fireball, burning wreck, smoke column and debris, or a spray plume on water (src/crash-effects.js).
const crashFx=createCrashEffects(scene,world.heightAt);const breakup=createAirframeBreakup(scene,world.heightAt);const crashCamera=createCrashCamera();
// Engineless sailplanes start on an aerotow behind a tug; Y lets go of the rope (src/aerotow.js).
const aerotow=new Aerotow(),towView=createTowView(scene,createAircraft,id=>aircraftType(id).groundClearance);
// Raptors circling in the thermals, and the columns of rising air in a sailplane (U toggles them).
const thermalView = createThermalView(scene, { atmosphere, groundAt: (x, z) => world.heightAt(x, z) });
const flight = new FlightController(world.heightAt, settings.aircraft);
const altitudeReminder = new AltitudeReminder();
let altitudeControls = null;
// Close first: blurring an edited field can commit it. That commit must happen before the fresh flight forgets it.
function resetAltitudeReminder(){altitudeControls?.close();altitudeReminder.reset();altitudeControls?.refresh();}
// Wind (src/wind.js) is its own choice, calm unless the pilot picked one; it carries over resets and aircraft changes.
flight.setWind(settings.wind,{immediate:true});
const landing = new LandingMission(selection.field);
// Scored activities never run together; the wind owner ends before the next one starts (src/activities.js).
const course = new CheckpointCourse(), practice = new CrosswindPractice(landing), recovery = new StallRecovery(), missionRun = new MissionRun(), activities = new Activities(landing, course, practice, recovery, missionRun);
const signalProbe=document.createElement('span');signalProbe.style.color='var(--accent)';document.body.appendChild(signalProbe);
const signalColor=getComputedStyle(signalProbe).color;signalProbe.remove();
let landingCues = createLandingGuidance(scene,landing.field,signalColor);
// Cues belong to one field and runway: a mission elsewhere frees them and builds fresh ones.
function setMissionCues(field){if(landingCues.field.id===field.id&&landingCues.field.runway===field.runway)return;landingCues.dispose();landingCues=createLandingGuidance(scene,field,signalColor);}
let missionResultShown=false;
const courseGates=createCourseGates(scene,course.course,world.heightAt,signalColor);
// Catalog mission markers (src/mission-markers.js): beacons, gates and landing circles for the mission underway.
const missionMarkers=createMissionMarkers(scene,world.heightAt,signalColor);
// Ghost runs (src/ghost.js): the mission's best run flies beside the pilot as a translucent aircraft of its type.
// On board (src/payload.js): the passengers or the load a mission carries, read from the flight each frame.
const payloadMonitor=new PayloadMonitor();let payloadRowHtml='';
// Emergencies (missions of kind 'emergency'): the run raises an 'emergency' event; the system fails, the Mayday call is offered, ATC names the divert field.
let emergencyDivert=null;
// The race field (src/race-field.js): three AI rivals fly every race's gates, each a pre-flown line placed at the mission clock.
let raceRivals=null,rivalMeshes=[],raceStandings=null,raceLineHtml='';const rivalAt={};
function setRaceField(field){for(const m of rivalMeshes){scene.remove(m.group);m.dispose?.();}rivalMeshes=[];raceRivals=field;raceStandings=null;if(!field)return;
 for(const r of field){const a=createAircraft(r.aircraft);a.paint.apply({preset:'custom',colors:r.livery,scheme:rivalScheme(r.callsign)});a.group.name=`rival-${r.callsign}`;a.group.visible=false;a.group.traverse(o=>{if(o.isLight)o.visible=false;});scene.add(a.group);rivalMeshes.push(a);}}
function updateRaceField(g){const el=$('mission-race');if(!raceRivals||!missionRun.mission){if(!el.hidden)el.hidden=true;return;}
 const t=missionRun.elapsed;raceRivals.forEach((r,i)=>{const m=rivalMeshes[i];if(!m)return;const at=ghostAt(r.samples,t,rivalAt);if(!at||at.ended||!missionRun.active){m.group.visible=false;return;}m.group.position.set(at.x,at.y,at.z);m.group.quaternion.set(at.qx,at.qy,at.qz,at.qw);m.group.visible=true;});
 raceStandings=standings(raceRivals,missionRun,g&&Number.isFinite(g.distance)?g.distance:null);const v=standingsView(raceStandings);if(!v){el.hidden=true;return;}
 const html=`<span class="race-position">P${v.position}</span><span class="race-line">${v.line}</span><span class="race-rows">${v.rows.map(r=>`<b class="${r.you?'you':''}">${r.position}</b>`).join('')}</span>`;
 if(html!==raceLineHtml){raceLineHtml=html;el.innerHTML=html;el.hidden=false;}}

function renderPayloadRow(){const v=missionRun.active?payloadRowView(payloadMonitor):null,el=$('mission-payload');if(!v){if(!el.hidden){el.hidden=true;payloadRowHtml='';}return;}
 const html=`<span class="payload-faces ${v.mood}">${v.icons.map(i=>`<i data-lucide="${i}"></i>`).join('')}</span><span class="payload-label">${v.label}</span><em class="payload-reaction">${v.reaction}</em>`;
 if(html!==payloadRowHtml){payloadRowHtml=html;el.innerHTML=html;el.hidden=false;refreshIcons();}}
let ghosts=loadGhosts(),ghostMesh=null,ghostType=null,ghostTrail=null;const ghostAtOut={},ghostTrailOut={},GHOST_TRAIL=48;
const ghostMaterial=new THREE.MeshBasicMaterial({color:signalColor,transparent:true,opacity:.5,depthWrite:false});
function ghostTrailLine(){if(ghostTrail)return ghostTrail;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(GHOST_TRAIL*3),3));ghostTrail=new THREE.Line(g,new THREE.LineBasicMaterial({color:signalColor,transparent:true,opacity:.55,depthWrite:false}));ghostTrail.frustumCulled=false;ghostTrail.visible=false;scene.add(ghostTrail);return ghostTrail;}
function setGhostMesh(typeId){if(ghostMesh&&ghostType===typeId)return ghostMesh;if(ghostMesh){scene.remove(ghostMesh);ghostMesh=null;}
 const a=createAircraft(typeId);a.group.traverse(o=>{if(o.isLight)o.visible=false;if(o.isMesh){o.material=ghostMaterial;o.castShadow=false;o.receiveShadow=false;}});a.group.name='ghost';a.group.visible=false;
 ghostMesh=a.group;ghostType=typeId;scene.add(ghostMesh);ghostTrailLine();return ghostMesh;}
function updateGhost(){const gh=missionRun.ghost,el=$('mission-ghost');if(!gh||!ghostMesh){if(ghostMesh)ghostMesh.visible=false;if(ghostTrail)ghostTrail.visible=false;el.hidden=true;return;}
 const o=missionRun.objective,st=ghostStatus(gh,missionRun,o&&Number.isFinite(o.x)&&Number.isFinite(o.z)?{x:o.x,z:o.z}:null,ghostAtOut);
 if(!st){ghostMesh.visible=false;ghostTrail.visible=false;el.hidden=true;return;}
 const at=st.at;ghostMesh.position.set(at.x,at.y,at.z);ghostMesh.quaternion.set(at.qx,at.qy,at.qz,at.qw);ghostMesh.visible=!at.ended;
 const pos=ghostTrail.geometry.attributes.position;for(let i=0;i<GHOST_TRAIL;i++){const p=ghostAt(gh.samples,Math.max(0,at.t-i*.1),ghostTrailOut);pos.setXYZ(i,p.x,p.y,p.z);}pos.needsUpdate=true;ghostTrail.visible=ghostMesh.visible&&at.t>.3;
 const line=ghostLine(st),short=ghostReading(st),v=$('mission-ghost-value');el.hidden=false;if(v.textContent!==short){v.textContent=short;el.title=line;}}
// Glide-path lights follow the mission's runway while one is underway, otherwise the selected one; they read the aircraft, never the camera.
const glideLights=createGlideLights(scene);
// Tyre smoke and skid dust at each touchdown (src/tyre-smoke.js), on the flight clock so it freezes with the flight.
const tyreSmoke=createTyreSmoke(scene),smokeStill=new THREE.Vector3();
// Contrails behind the jets high up (src/contrails.js), on the flight clock; Performance quality draws none.
const contrails=createContrails(scene);
// Rain beading and streaking on the windscreen in the cockpit view under overcast (src/windscreen-rain.js).
const windscreenRain=createWindscreenRain(camera);
function updateGlideLights(){const s=flight.state;glideLights.setField(landing.status==='idle'?selection.field:landing.field);glideLights.update(s.position,landingProfile(flight.type),{grounded:s.grounded,crashed:s.crashed||activities.finished});}
flight.toggleAutopilot();
const audio = new FlightAudio();
// Touchdown feedback (src/touchdown.js): each new wheel or skid contact once, as a short sound and a camera-local settle.
// Read-only on the flight; resets, retries, runway starts and aircraft changes resynchronise it without an event.
const touchdown=new TouchdownDetector(flight.state),reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
let settle=null,lastTouchdown=null;const settleOffset=new THREE.Vector3();
function resetTouchdown(){touchdown.sync(flight.state);settle=null;lastTouchdown=null;audio.stopTouchdown();tyreSmoke.clear();}
function updateTouchdown(){
 if(activities.finished){touchdown.sync(flight.state);settle=null;audio.stopTouchdown();return;}
 const record=touchdown.update(flight.state);if(!record)return;flightLandings++;
 // Free flight reports each landing's rate and grade (src/landing-rate.js); missions score touchdowns themselves.
 {const r0=touchdownResponse(record,flight.type);if(flightBestSink===null||r0.sink<flightBestSink)flightBestSink=r0.sink;
  if(activities.kind==='free'&&landing.status==='idle'&&course.status==='idle'){const l=landingReport(r0.sink,r0.severity,settings.units),rec=recordLanding(landingRecords,flight.type.id,r0.sink);if(rec.improved||rec.first){landingRecords=rec.records;saveRecords(landingRecords);}const where=runwayTouchdownText(runwayTouchdown(AIRPORTS,record.position,record.heading));toast(rec.improved?`${l.text} · Personal best`:l.text,l.tone,where);}}
 const r=touchdownResponse(record,flight.type),out=touchdownOutputs({paused,dialogOpen:dialog.open,hidden:document.hidden,soundOn:audio.enabled,audioRunning:audio.context?.state==='running',reducedMotion:!!reducedMotion?.matches});
 const sound=out.sound&&audio.playTouchdown(r.sound);
 tyreSmoke.emit(record,flight.type,flight.state,world.heightAt,groundVelocity(flight.state,flight.type)??smokeStill,settings.quality);
 settle=out.motion?{start:frameTime,duration:r.impulse.duration,cockpit:r.impulse.cockpit,outside:r.impulse.outside}:null;
 lastTouchdown={kind:r.kind,contact:r.contact,level:r.level,severity:r.severity,sink:r.sink,speed:r.speed,gain:sound?audio.touchdownVoice?.gain??r.sound.gain:0,impulse:out.motion?{...r.impulse}:null,sound,motion:out.motion,time:record.time,count:(lastTouchdown?.count??0)+1};
}
let paused=false, view=settings.camera, frameTime=0, orbitAngle=0.45, orbitHeight=9, orbitDistance=31;
const keys=new Set();
const touch={pitch:0,roll:0,yaw:0,throttle:0,brake:0,trim:0};
const mouse={pitch:0,roll:0,active:false};
const controls=new FlightInputs(performance.now()/1000,settings.response);
const throttlePointers=new globalThis.Map();
const yawPointers=new globalThis.Map();
const brakePointers=new Set();
const trimPointers=new globalThis.Map();
// DOM timestamps retain the hold duration when rendering delays delivery of both events.
function queueControls(now=performance.now()/1000){
 const pressed=(...codes)=>codes.some(code=>keys.has(code))?1:0;
 const inputs={pitch:(pressed('KeyS','ArrowDown')-pressed('KeyW','ArrowUp')+touch.pitch+(mouse.active?mouse.pitch:0))*(settings.invertPitch?-1:1),roll:pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')+touch.roll+(mouse.active?mouse.roll:0),yaw:pressed('KeyE')-pressed('KeyQ')+touch.yaw,throttle:pressed('ShiftLeft','ShiftRight')-pressed('ControlLeft','ControlRight')+touch.throttle,brake:flight.type.flight.rotorcraft?0:Math.max(pressed('KeyB'),touch.brake),
  // Pitch trim (src/flight.js): ] turns the wheel nose up, [ nose down. Never inverted, never a reason to drop assist.
  trim:hasPitchTrim(flight.type)?THREE.MathUtils.clamp(pressed('BracketRight')-pressed('BracketLeft')+touch.trim,-1,1):0};
 // Manual intent disengages assist before the gradual onset, including very short taps.
 if(Math.abs(inputs.pitch)+Math.abs(inputs.roll)+Math.abs(inputs.yaw)>(flight.type.flight.rotorcraft?0.001:0.12)||(flight.type.flight.rotorcraft&&Math.abs(inputs.throttle)>.001))flight.state.autopilot=false;
 controls.set(inputs,now);
}
function clearControls(){
 keys.clear();touch.pitch=touch.roll=touch.yaw=touch.throttle=touch.brake=touch.trim=0;mouse.pitch=mouse.roll=0;mouse.active=false;
 throttlePointers.clear();yawPointers.clear();brakePointers.clear();trimPointers.clear();for(const id of ['trim-up','trim-down'])$(id).classList.remove('active');flight.state.brake=0;$('touch-brake').classList.remove('active');$('touch-brake').setAttribute('aria-pressed','false');resetYoke();controls.reset(performance.now()/1000);
}
const cameraPosition=new THREE.Vector3(),target=new THREE.Vector3(),offset=new THREE.Vector3();
const horizontalQuat=new THREE.Quaternion(),horizontalEuler=new THREE.Euler();
// An aerobatic aircraft is followed along its nose, so the outside cameras never flip at the top of a loop.
const followFrame=new FollowFrame();
let initialCamera=true, cockpit=createCockpit(settings.aircraft), toastTimeout, lastNotice='', lastCrash=false, sceneDirty=true;
// Three.js rebuilds GPU resources first; paused flights still need one fresh
// scene draw after restoration, even without a resize or camera interaction.
renderer.domElement.addEventListener('webglcontextrestored',()=>{sceneDirty=true;});
// Cockpit decks hang on a rig at the pilot's eye point, fixed to the airframe, so the head can turn inside them (drag to look, wheel to zoom, double-click to recentre).
const cockpitRig=new THREE.Group();cockpitRig.name='cockpit rig';scene.add(cockpitRig);cockpitRig.add(cockpit);cockpit.visible=false;attachExterior(cockpit);
function attachExterior(c){const e=c?.userData.exterior?.group;if(e){cockpitRig.add(e);e.visible=c.visible;}}
function detachExterior(c){const e=c?.userData.exterior?.group;if(e){cockpitRig.remove(e);disposeObject(e);}}
const cockpitWorld={heightAt:(x,z)=>world.heightAt(x,z),airports:AIRPORTS,navaids:NAVAIDS};
const head={yaw:0,pitch:0,zoom:1};let headDrag=null;const cockpitShake=new CockpitShake(),shakeOffset=new THREE.Vector3(),shakeQuat=new THREE.Quaternion(),shakeAxis=new THREE.Vector3(0,0,1);let canFlyNow=false;const headEuler=new THREE.Euler(0,0,0,'YXZ'),headQuat=new THREE.Quaternion();
function recentreHead(){head.yaw=0;head.pitch=0;head.zoom=1;sceneDirty=true;}
const weatherData={clear:{label:'Clear skies',icon:'sun',temperature:'18°C',time:'14:32'},golden:{label:'Golden hour',icon:'cloud-sun',temperature:'16°C',time:'17:10'},overcast:{label:'Cloud cover',icon:'cloud',temperature:'12°C',time:'11:20'}};
const windChoices={calm:{label:'Calm',description:'Still air, as before.'},breeze:{label:'Breeze',description:'A steady wind; it drifts you off track.'},gusts:{label:'Gusts',description:'Stronger, gusting and veering wind.'}};
const windReport=()=>{const t=windText(flight.wind.config);return t==='Calm'?'Wind calm':`Wind ${t}`;};
// It reads the wind blowing (crosswind practice's while it owns it), so the activity UI refreshes it; it only writes on a change.
let weatherText='';
function updateWeatherPanel(){const w=weatherData[settings.weather],html=`${w.temperature} <span class="separator">/</span> ${windReport()}`;if(html!==weatherText)$('weather-description').innerHTML=weatherText=html;}
function setWeather(value,notify=true){contrails.setWeather(value);
 settings.weather=value;world.setWeather(value);sceneDirty=true;const w=weatherData[value];
 $('weather-label').textContent=w.label;updateWeatherPanel();$('world-time').textContent=clockText(settings.time??PRESET_HOURS[value]);
 const b=$('weather-btn');b.querySelector('svg').outerHTML=`<i data-lucide="${w.icon}"></i>`;refreshIcons();saveSettings();if(notify)toast(`${w.label} selected`);
}
// The time of day (src/time-of-day.js) lights the world over the weather: dawn, noon, dusk or a moonlit night. null
// shows the weather preset's own hour, which choosing a preset returns to.
const TIME_CHIPS=[['Dawn',7],['Noon',12.5],['Dusk',18.25],['Night',22]];
function setTime(value,notify=true){bloom.resetExposure();settings.time=value===null||value===undefined?null:((Number(value)%24)+24)%24;world.setTime(settings.time);sceneDirty=true;
 const text=clockText(settings.time??PRESET_HOURS[settings.weather]);$('world-time').textContent=text;const out=$('time-of-day-value');if(out)out.textContent=text;saveSettings();if(notify)toast(`${text} selected`);}
// The wind blends in over a few flight seconds (src/wind.js), so a change never jolts the aircraft; the light is separate.
function setWind(value,notify=true){
 if(!windChoices[value])return false;
 // The activity that owns the wind saves the new choice and hands it back on exit (src/activity-wind.js).
 if(activities.holdPilotChoice(value)){settings.wind=value;saveSettings();updateWeatherPanel();if(notify)toast(`${windChoices[value].label} saved · it returns when this activity ends`);return true;}
 settings.wind=value;flight.setWind(value);sceneDirty=true;updateWeatherPanel();saveSettings();
 if(notify)toast(value==='calm'?'Calm air selected':`${windChoices[value].label} selected · ${windText(WIND_PRESETS[value])}`);return true;
}
function setQuality(value){settings.quality=value;bloom.setQuality(value);world.setLensFlare(!bloom.enabled);landingLight.setEnabled(value!=='low');contrails.setEnabled(value!=='low');resolution.setBase(qualityRatio(value),value);renderer.shadowMap.enabled=value!=='low';world.setQuality?.(value);miniMap?.setQuality(value);chartMap?.setQuality(value);sceneDirty=true;$('quality-label').textContent=value.charAt(0).toUpperCase()+value.slice(1);saveSettings();}
world.setTime(settings.time);setWeather(weatherData[settings.weather]?settings.weather:'clear',false);setQuality(settings.quality);
applyDisplay();
function toast(message,tone='',detail=''){if(menuState.open)return;$('toast').textContent=message;if(detail){const d=document.createElement('small');d.textContent=detail;$('toast').append(d);}$('toast').dataset.tone=tone;$('toast').classList.add('visible');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').classList.remove('visible'),3000);}
function iconButton(id,icon){$(id).innerHTML=`<i data-lucide="${icon}"></i>`;refreshIcons();}
// Pause card: the flight so far (where, how long, how far, how high) and the keys that resume or restart it.
function showPauseSummary(){const s=flight.state,p=s.position,u=settings.units,agl=Math.max(0,p.y-world.heightAt(p.x,p.z)),free=activities.kind==='free'&&landing.status==='idle'&&course.status==='idle';
 $('pause-eyebrow').textContent=`Flight paused · ${flight.type.name}`;
 $('pause-where').textContent=`${$('mission-title').textContent} · ${s.grounded?'on the ground':`${withUnit('altitude',agl,u)} above the ground`} at ${withUnit('speed',Math.abs(s.speed),u)}.`;
 $('pause-metrics').innerHTML=[['Flight time',formatTime(s.flightTime),''],['Distance',(s.distance/1852).toFixed(1),' NM'],['Highest',formatMeasure('altitude',Math.max(flightMaxAlt,p.y),u),` ${unitLabel('altitude',u)}`]].map(([l,v,u])=>`<div><dt>${l}</dt><dd>${v}${u?`<small>${u}</small>`:''}</dd></div>`).join('');
 $('pause-restart-label').textContent=free?'Restart flight':'Retry mission';}
function setPaused(value){
 if(flight.state.crashed||activities.finished)return;
 paused=value;sceneDirty=true;if(paused)showPauseSummary();$('pause-overlay').hidden=!paused;$('sim-status').textContent=paused?'Simulation paused':'Live simulation';
 $('pause-btn').setAttribute('aria-label',paused?'Resume flight':'Pause flight');iconButton('pause-btn',paused?'play':'pause');
 if(paused)clearControls();
}
// The flight's path so far for its log sketch: where it started, one point a second, and where it is now.
const liveRoute=()=>[trailOrigin,...flightTrail,flight.state.position];
function saveFlight(){const s=flight.state;if(s.flightTime<10)return;const entry={date:new Date().toISOString(),time:s.flightTime,distance:s.distance,maxAltitude:flightMaxAlt,aircraft:s.aircraft,outcome:s.crashed?'crashed':s.grounded?'ground':'air',landings:flightLandings,route:sketchRoute(liveRoute()),...(flightBestSink===null?{}:{bestSink:flightBestSink})};savedFlights=recordFlight(savedFlights,entry);storeFlights(savedFlights);}
let flightMaxAlt=flight.state.position.y,flightLandings=0,flightBestSink=null;
// Personal-best landings per aircraft (src/landing-records.js), shown in Explore's roster.
let landingRecords=loadRecords();
function restart(notify=true){systems.reset();atmosphere.profile=null;atmosphere.clearMicrobursts();cloudDeck.set(null);autopilot.reset();if(notify)leaveMenuForFlight();resetAltitudeReminder();closeHeadingSelect();if(activities.kind==='mission'){startMission();return;}if(activities.kind==='recovery'){startRecovery();return;}if(activities.kind==='crosswind'){startCrosswind();return;}if(landing.status!=='idle'){startLanding();return;}if(course.status!=='idle'){startCourse();return;}saveFlight();flight.reset();flight.toggleAutopilot();resetTouchdown();flightMaxAlt=flight.state.position.y;flightLandings=0;flightBestSink=null;flightTrail.length=0;trailOrigin.copy(flight.state.position);sceneDirty=true;paused=false;lastCrash=false;initialCamera=true;clearControls();$('pause-overlay').hidden=true;$('crash-overlay').hidden=true;$('sim-status').textContent='Live simulation';iconButton('pause-btn','pause');updateAssist();if(notify)toast('A fresh start. You have the skies.');}
// Every label that names the aircraft reads from the active fleet type.
// Rotorcraft land on fixed skids unless their type has fixed wheels; hover collective is per type.
const wheeled=t=>t.landingGear==='wheels',hoverPercent=t=>Math.round(t.flight.hoverCollective*100),capital=w=>w[0].toUpperCase()+w.slice(1);
function updateAircraftLabels(){
 const t=flight.type,h=!!t.flight.rotorcraft;$('aircraft-name').textContent=t.name;$('aircraft-type').textContent=`${t.type} · ${t.registration}`;$('aircraft-badge').textContent=t.badge;
 $('throttle-label').textContent=h?'Collective':'Throttle';$('throttle-slider').setAttribute('aria-label',h?'Rotor collective':'Engine throttle');
 $('touch-power-label').textContent=h?'Collective':'Power';$('throttle-up').setAttribute('aria-label',h?'Increase collective':'Increase throttle');$('throttle-down').setAttribute('aria-label',h?'Decrease collective':'Decrease throttle');
 $('touch-yaw').hidden=!h;$('touch-brake').hidden=h;$('touch-gear').hidden=h||!!t.fixedGear;$('touch-flaps').hidden=h||!!t.noFlaps;$('touch-config').hidden=h||(!!t.fixedGear&&!!t.noFlaps);$('touch-trim').hidden=!hasPitchTrim(t);$('trim-btn').disabled=!hasPitchTrim(t);$('trim-btn').title=hasPitchTrim(t)?'Pitch trim, + nose up: [ nose down, ] nose up, T or click for neutral':h?'No pitch trim on a helicopter':'Holds any attitude hands-off · no trim needed';lastTrim=null;$('touch-yoke').setAttribute('aria-label',h?'Touch cyclic: forward, backward, left and right':'Touch flight joystick');
 $('gear-btn').disabled=h||!!t.fixedGear;$('flaps-btn').disabled=h||!!t.noFlaps;$('gear-btn').title=h?(wheeled(t)?'Fixed wheeled landing gear · always down':'Fixed landing skids'):t.fixedGear?'Fixed landing gear · always down':'Landing gear (G)';$('flaps-btn').title=h||t.noFlaps?'No flaps on this aircraft':'Flaps (F)';
 $('gear-label').textContent=h&&!wheeled(t)?'Skids':'Gear';$('flaps-label').textContent='Flaps';
 $('world').setAttribute('aria-label',h?'Helicopter world. W/S cyclic forward/backward, A/D lateral cyclic, Q/E yaw, Shift/Control collective, Space hover hold.':`Flight world. Use arrow keys to fly, shift and control for throttle, hold B for wheel brakes on the ground.${hasPitchTrim(t)?' Hold right bracket to trim nose up, left bracket to trim nose down, T for neutral trim.':''}`);
 $('key-hints').innerHTML=h?'<span><kbd>W</kbd><kbd>S</kbd>Cyclic</span><span><kbd>A</kbd><kbd>D</kbd>Lateral</span><span><kbd>Q</kbd><kbd>E</kbd>Yaw</span><span><kbd>⇧</kbd><kbd>Ctrl</kbd>Collective</span><span><kbd>Space</kbd>Hover hold</span>':'<span><kbd>W</kbd><kbd>S</kbd>Pitch</span><span><kbd>A</kbd><kbd>D</kbd>Roll</span><span><kbd>Q</kbd><kbd>E</kbd>Rudder</span><span><kbd>⇧</kbd><kbd>Ctrl</kbd>Throttle</span><span><kbd>B</kbd>Brakes</span>'+(hasPitchTrim(t)?'<span><kbd>[</kbd><kbd>]</kbd>Trim</span>':'')+'<span><kbd>P</kbd>Pause</span>';
}
// Switching aircraft saves the current flight, then starts the new type fresh in the air with flight assist on.
function setAircraft(id){systems.reset();atmosphere.profile=null;atmosphere.clearMicrobursts();autopilot.reset();
 const type=aircraftType(id);if(type.id===flight.type.id)return false;
 const was=activities.kind;cancelLanding(false);saveFlight();flight.setAircraft(type.id);settings.aircraft=type.id;saveSettings();
 scene.remove(aircraft.group);aircraft.dispose?.();aircraft=createAircraft(type.id);aircraft.paint.apply(loadAircraftTheme(type.id));scene.add(aircraft.group);world.reflectSky(aircraft.group);world.fitShadow(aircraft.group);aircraft.setCockpit(view==='cockpit');
 detachExterior(cockpit);cockpitRig.remove(cockpit);disposeObject(cockpit);cockpit=createCockpit(type.id);cockpitRig.add(cockpit);cockpit.visible=view==='cockpit';attachExterior(cockpit);recentreHead();
 restart(false);updateAircraftLabels();toast(`${type.name} ready · ${was==='course'?'course cancelled · ':was==='crosswind'?'crosswind practice ended · ':was==='recovery'?'stall recovery ended · ':was==='mission'?'mission cancelled · ':''}a fresh start in the air`);return true;
}
// ?airport=<id>&runway=<nn> selects a field as the picker does; &start=runway or &start=approach begins there.
// Selected airport and mission field for other views (the navigation map): airportState() here, window.aeronaut.getAirport(),
// and an 'aeronaut:airport' window event with the same detail whenever the selection or the mission field changes.
// `selected` is the field departures and new missions use; `mission` is the field of the mission underway (null in free flight).
const airportState=()=>({selected:selection.snapshot(),mission:landing.status==='idle'?null:{...describeField(landing.field),status:landing.status,phase:landing.phase}});
function announceAirport(){window.dispatchEvent(new CustomEvent('aeronaut:airport',{detail:airportState()}));}
// The daily challenge (src/daily-challenge.js): today's mission, aircraft, wind and light for everyone; local bests per day.
const daily=dailyChallenge();let dailyRecords=loadDaily(),dailyRunning=false,dailyPrevious=null,dailyRecord=null;
function updateAirportUI(){$('landing-entry').innerHTML=`Land at ${selection.airport.name} <i data-lucide="arrow-up-right"></i>`;$('daily-entry').innerHTML=`${dailyEntryText(daily)} <i data-lucide="calendar-check"></i>`;$('missions-entry').innerHTML=`Missions · ${MISSIONS.length} to fly <i data-lucide="flag"></i>`;refreshIcons();}
selection.addEventListener('change',()=>{sceneDirty=true;settings.airport=selection.id;settings.runway=selection.runway;saveSettings();updateAirportUI();announceAirport();});
const query=new URLSearchParams(location.search);
if(query.has('airport'))selection.select(query.get('airport'),query.get('runway')||undefined);
const surfaceName=f=>f.surface==='grass'?'grass':'paved';
// A free-flight start on a 3° final, placed as the landing mission places it; no mission runs.
function approachStart(field=selection.field){systems.reset();atmosphere.profile=null;atmosphere.clearMicrobursts();cloudDeck.set(null);autopilot.reset();leaveMenuForFlight();cancelLanding(false);saveFlight();const m=new LandingMission(field);m.start(flight);m.cancel();resetTouchdown();flightMaxAlt=flight.state.position.y;flightLandings=0;flightBestSink=null;flightTrail.length=0;trailOrigin.copy(flight.state.position);paused=false;lastCrash=false;initialCamera=true;sceneDirty=true;clearControls();$('pause-overlay').hidden=$('crash-overlay').hidden=true;updateAssist();toast(`${field.name} · final for runway ${field.runway}`);}
// A fresh departure: any aircraft may try any field in free flight; a poor fit is named, not refused.
// IMC approach: above an overcast (base 400 ft, tops 3,300 ft) 20 km out on the selected runway's localizer and glide
// path, gear down, with the autopilot, autothrottle and APR flying the ILS down through the cloud.
function imcApproach(field=selection.field){if(!field)return false;if(flight.type.flight.rotorcraft)setAircraft('airliner');restart(false);placeImc(field);
 sceneDirty=true;toast(`IMC approach · ${field.ident??''} ${field.runway??''} · overcast 400 ft, tops 3,300 ft · the autopilot flies the ILS`);return true;}
// In cloud 20 km out on the ILS with the autopilot coupled: the IMC start, and lesson 11's.
function placeImc(field){
 const s=flight.state,t=runwayPoint(0,0,field),fx=Math.sin(field.heading),fz=-Math.cos(field.heading),dist=20000;
 s.position.set(t.x-fx*dist,field.elevation+(flight.type.groundClearance??2.8)+Math.tan(3*Math.PI/180)*(dist+300),t.z-fz*dist);
 Object.assign(s,{heading:field.heading,pitch:0,bank:0,gearDown:true,speed:(flight.type.landing?.speed||40)*1.25,throttle:0.6,spool:0.6});
 if(!flight.type.noFlaps&&!flight.type.flight.rotorcraft)s.flaps=1;flight.setQuaternion();flight.holdHeading=field.heading;
 cloudDeck.set(field);autopilotPanel.update();autopilot.engage(flight);if(!autopilot.autothrottle)autopilot.toggleAutothrottle(flight);autopilot.setApproach(flight);
 sceneDirty=true;resetTouchdown();trailOrigin.copy(flight.state.position);initialCamera=true;}
function toggleThermals(){const on=!(thermalView.snapshot().helpers??['glider','motorglider'].includes(flight.type.id));thermalView.setHelpers(on);toast(on?'Thermals shown · columns of rising air under the clouds':'Thermals hidden · find them by the birds and the variometer');}
// The soaring start: the Sylph S15 sailplane released above the field, a few hundred metres from the nearest thermal
// and heading for it.
function soaringStart(){setAircraft('glider');restart(false);const s=flight.state,p=s.position;const t=atmosphere.thermalMarks().filter(m=>m.base-world.heightAt(m.x,m.z)>900).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];if(!t){toast('No thermals in this weather · try clear skies');return false;}
 const back=t.radius*3,dir=Math.atan2(t.x-p.x,-(t.z-p.z)),x=t.x-Math.sin(dir)*back,z=t.z+Math.cos(dir)*back,y=world.heightAt(x,z)+650;
 flight.runwayStart(x,y,z,dir);Object.assign(s,{grounded:false,gearDown:false,speed:28,throttle:0,spool:0});s.position.set(x,y,z);s.velocity.set(Math.sin(dir)*28,0,-Math.cos(dir)*28);flight.setQuaternion();flight.syncAirspeed();
 atmosphere.profile=null;atmosphere.clearMicrobursts();trailOrigin.copy(s.position);initialCamera=true;sceneDirty=true;toast(`Released at ${Math.round(650/0.3048)} ft · a thermal (↑${t.strength.toFixed(1)}) lies ahead under the cloud: circle in the lift`);return true;}
// The windshear scenario: the air start on final, with a microburst on the approach path ahead (src/atmosphere.js).
function windshearStart(){restart(false);const s=flight.state,fx=Math.sin(s.heading),fz=-Math.cos(s.heading);atmosphere.addMicroburst({x:s.position.x+fx*2600,z:s.position.z+fz*2600});atmosphere.profile=null;sceneDirty=true;toast('A storm cell sits on the approach · watch for WINDSHEAR: full power, pitch 15°');return true;}
// The autorotation scenario: the Laret H4 at 1,500 ft and 50 kt over the valley when its engine quits.
function autorotationStart(){if(!flight.type.flight.rotorcraft)setAircraft('helicopter');restart(false);const s=flight.state,f=flight.type.flight,x=s.position.x,z=s.position.z,h=s.heading,y=world.heightAt(x,z)+460;
 flight.runwayStart(x,y,z,h);s.position.set(x,y,z);Object.assign(s,{grounded:false,autopilot:false,throttle:f.hoverCollective,spool:f.hoverCollective,rotorSpeed:1});s.velocity.set(Math.sin(h)*26,0,-Math.cos(h)*26);flight.setQuaternion();flight.syncAirspeed();
 trailOrigin.copy(s.position);initialCamera=true;sceneDirty=true;systems.fail('engine','failure');toast('Engine failure · collective down, nose down for 45 kt, flare at 120 ft, cushion at 50 ft');return true;}
// The engine-out scenario: the air start with one engine (?engine=1..4 on a multi-engine type) or every engine failed.
function engineOutStart(engine=null){restart(false);systems.configure(flight.type);const i=Number(engine)-1;if(engine!=null&&engine!==''&&systems.engineCount>1&&systems.failEngine(Math.min(systems.engineCount-1,Math.max(0,i)),'failure'))toast(`Engine ${Math.min(systems.engineCount,Math.max(1,i+1))} has failed · hold it straight with rudder`);else{systems.fail('engine','failure');toast('Your engine has failed · pitch for best glide and find a field');}}
// An amphibian can start afloat on Lake Azure, wheels up, pointing up 3 km of open water (src/ondine-a6.js).
const LAKE_START={x:-1800,z:-2800,heading:0};
function lakeStart(){if(!flight.type.flight.amphibian)setAircraft('amphibian');runwayStart();const {x,z,heading}=LAKE_START;flight.runwayStart(x,Math.max(10,world.heightAt(x,z))+flight.type.groundClearance,z,heading);flight.state.gearDown=false;resetTouchdown();trailOrigin.copy(flight.state.position);toast('Afloat on Lake Azure','','Wheels up for the water · G lowers them for a runway');}
function runwayStart(field=selection.field){systems.reset();atmosphere.profile=null;atmosphere.clearMicrobursts();cloudDeck.set(null);autopilot.reset();
 leaveMenuForFlight();
 cancelLanding(false);restart(false);const p=runwayPoint(100,0,field);flight.runwayStart(p.x,world.heightAt(p.x,p.z)+(flight.type.groundClearance??2.8),p.z,field.heading);resetTouchdown();trailOrigin.copy(flight.state.position);updateAssist();initialCamera=true;sceneDirty=true;
 const fit=suitability(field,flight.type.id),hint=flight.type.runwayHint;
 toast(fit.rating==='unsuitable'?`${flight.type.name}: ${fit.reason.toLowerCase()} · ${field.name} has ${field.runwayLength.toLocaleString('en')} m ${surfaceName(field)}`:/^Runway \d+/.test(hint)?hint.replace(/^Runway \d+/,`${field.name} · runway ${field.runway}`):`${field.name} · ${hint}`);
}
// Starts a scored mission at a field (default: retry the current mission's field). Unsuited aircraft get the brief instead.
function startLanding(field=landing.field){
 leaveMenuForFlight();
 if(!missionAvailability(field,flight.type.id).available){cancelLanding(false);showDialog('landing');return false;}
 resetAltitudeReminder();saveFlight();activities.startLanding(flight,field);resetTouchdown();setMissionCues(field);flightMaxAlt=flight.state.position.y;flightLandings=0;flightBestSink=null;flightTrail.length=0;trailOrigin.copy(flight.state.position);trailClock=0;
 paused=false;lastCrash=false;initialCamera=true;sceneDirty=true;missionResultShown=false;clearControls();
 $('pause-overlay').hidden=$('crash-overlay').hidden=$('landing-result').hidden=true;
 $('pause-btn').setAttribute('aria-label','Pause flight');iconButton('pause-btn','pause');
 settings.showHud=true;applyDisplay();saveSettings();
 setMissionCollapsed(false);
 updateAssist();updateLandingUI();announceAirport();toast(landing.profile.helicopter?'You have control · gently lower collective to settle in the box':`You have control · follow runway ${field.runway}, then flare and idle power`);return true;
}
// Ends whichever scored activity is underway; every caller wants free flight next.
function cancelLanding(fresh=false){
 resetAltitudeReminder();activities.cancel();restoreMissionWind();if(cloudDeck.active)cloudDeck.set(null);missionResultShown=false;$('landing-result').hidden=true;landingCues.show(false);
 updateLandingUI();announceAirport();if(fresh){restart(false);toast('Free flight · a fresh start in the air');}
}
// Starts (or retries) the checkpoint course in the current aircraft; an aircraft the course is not built for gets the brief.
function startCourse(){
 leaveMenuForFlight();
 if(!courseAvailability(flight.type).available){cancelLanding(false);showDialog('course');return false;}
 resetAltitudeReminder();saveFlight();activities.startCourse(flight);flight.toggleAutopilot();resetTouchdown();flightMaxAlt=flight.state.position.y;flightLandings=0;flightBestSink=null;flightTrail.length=0;trailOrigin.copy(flight.state.position);trailClock=0;
 paused=false;lastCrash=false;initialCamera=true;sceneDirty=true;missionResultShown=false;lastCourseEvent=null;clearControls();
 $('pause-overlay').hidden=$('crash-overlay').hidden=$('landing-result').hidden=true;
 $('pause-btn').setAttribute('aria-label','Pause flight');iconButton('pause-btn','pause');
 settings.showHud=true;applyDisplay();saveSettings();
 setMissionCollapsed(false);
 updateAssist();updateLandingUI();announceAirport();toast('Assist holds you level toward gate 1 · steer to take control');return true;
}
// Starts (or retries) crosswind practice in the current aircraft: the landing mission at Alpine Field 36 in its own wind.
// The selected airport is untouched; an aircraft the practice is not built for gets the brief instead.
function startCrosswind(){
 leaveMenuForFlight();
 if(!practiceAvailability(flight.type).available){cancelLanding(false);showDialog('crosswind');return false;}
 resetAltitudeReminder();saveFlight();activities.startCrosswind(flight);resetTouchdown();setMissionCues(landing.field);flightMaxAlt=flight.state.position.y;flightLandings=0;flightBestSink=null;flightTrail.length=0;trailOrigin.copy(flight.state.position);trailClock=0;
 paused=false;lastCrash=false;initialCamera=true;sceneDirty=true;missionResultShown=false;clearControls();
 $('pause-overlay').hidden=$('crash-overlay').hidden=$('landing-result').hidden=true;
 $('pause-btn').setAttribute('aria-label','Pause flight');iconButton('pause-btn','pause');
 settings.showHud=true;applyDisplay();saveSettings();
 setMissionCollapsed(false);
 const b=practiceBrief(flight.type);
 updateAssist();updateLandingUI();announceAirport();toast(`You have control · wind ${b.report} · crab ${b.side} into it`);return true;
}
// The Mira T2's manual stall-recovery attempt; unsupported aircraft stay selected until an explicit switch.
function startRecovery(){
 leaveMenuForFlight();
 if(!recoveryAvailability(flight.type).available){showDialog('recovery');return false;}
 resetAltitudeReminder();saveFlight();activities.startRecovery(flight);resetTouchdown();flightMaxAlt=flight.state.position.y;flightLandings=0;flightBestSink=null;flightTrail.length=0;trailOrigin.copy(flight.state.position);trailClock=0;
 paused=false;lastCrash=false;initialCamera=true;sceneDirty=true;missionResultShown=false;clearControls();closeHeadingSelect();
 $('pause-overlay').hidden=$('crash-overlay').hidden=$('landing-result').hidden=true;
 $('pause-btn').setAttribute('aria-label','Pause flight');iconButton('pause-btn','pause');
 settings.showHud=true;applyDisplay();saveSettings();setMissionCollapsed(false);
 updateAssist();updateLandingUI();announceAirport();toast('Mira T2 · calm air · idle power to slow; you have manual control');return true;
}
// Starts (or retries) a catalog mission (src/mission-catalog.js) in the current aircraft; one the aircraft cannot fly gets the brief instead.
// A mission that lands somewhere selects that field, so the navigation map and the glide-path lights point at it.
let briefMission=MISSIONS[0].id,missionProgress=loadProgress(),missionRecorded=false;
// The career (src/career.js): rank from the mission bests, pay for missions flown in owned aircraft, the hangar.
let career=loadCareer(),missionSettlement=null,missionPromotion=null,missionNewRatings=[];
// The charter board (src/charters.js): today's six jobs, built as missions and registered so briefs, starts and ?mission= find them.
let charterJobs=charterBoard(charterDay(),{home:career.home}),charterState=loadCharters();registerMissions(charterJobs.map(j=>j.mission));
// A mission may hold a wind (lesson 9's gusts): the pilot's own returns when it ends.
let missionWindPrevious=null;
function restoreMissionWind(){if(missionWindPrevious===null)return;const w=missionWindPrevious;missionWindPrevious=null;setWind(w,false);}
// The instructor speaks on the radio during a lesson: the tip of each objective as it begins, and a word on a restart.
function instruct(text){if(!text||missionRun.mission?.kind!=='lesson')return;atc.say('instructor','Instructor',text,flight.state.flightTime);radioKey='';}
function startDaily(){
 if(flight.type.id!==daily.aircraft)setAircraft(daily.aircraft);
 if(!dailyRunning){dailyPrevious={wind:settings.wind,weather:settings.weather};dailyRunning=true;}
 setWind(daily.wind,false);setWeather(daily.weather,false);dailyRecord=null;
 if(!startMission(daily.mission.id)){endDaily();return false;}
 toast(daily.title,'',`${daily.mission.name} · ${windChoices[daily.wind].label.toLowerCase()} · ${weatherData[daily.weather].label.toLowerCase()}`);return true;
}
// Leaving the daily (free flight, another mission, another aircraft) hands the pilot's own wind and light back.
function endDaily(){if(!dailyRunning)return;dailyRunning=false;const p=dailyPrevious;dailyPrevious=null;if(p){if(settings.wind!==p.wind)setWind(p.wind,false);if(settings.weather!==p.weather)setWeather(p.weather,false);}}
function startMission(id=missionRun.mission?.id){
 const mm=missionById(id);if(!mm)return false;briefMission=mm.id;leaveMenuForFlight();
 if(mm.kind==='lesson'&&isLocked(mm,missionProgress)){toast(`Lesson ${mm.lesson} is locked`,'',`Pass lesson ${mm.lesson-1} first`);showDialog('school');return false;}
 if(mm.kind==='lesson'&&flight.type.id!==mm.aircraft.recommended)setAircraft(mm.aircraft.recommended);
 if(!catalogAvailability(mm,flight.type).available){cancelLanding(false);showDialog('mission');return false;}
 resetAltitudeReminder();saveFlight();activities.startMission(flight,mm);if(missionRun.assist)flight.toggleAutopilot();resetTouchdown();
 missionRun.ghost=ghosts[mm.id]??null;if(missionRun.ghost)setGhostMesh(missionRun.ghost.aircraft);else if(ghostMesh)ghostMesh.visible=false;
 payloadMonitor.start(payloadFor(mm));renderPayloadRow();emergencyDivert=null;$('mission-guidance').classList.remove('emergency');setRaceField(raceField(mm));
 systems.reset();atmosphere.profile=null;atmosphere.clearMicrobursts();autopilot.reset();cloudDeck.set(null);for(const f of mm.failures??[])systems.fail(f,'failure');
 if(mm.wind){if(missionWindPrevious===null)missionWindPrevious=settings.wind;setWind(mm.wind,false);}else restoreMissionWind();
 if(mm.imc){const d=missionDestination(mm);if(d)cloudDeck.set(d);}
 if(mm.start.kind==='stand')placeAtStand(resolveAirport(mm.start.airport).field);
 if(mm.start.kind==='imc')placeImc(resolveAirport(mm.start.airport).field);
 if(mm.kind==='lesson'){const o=mm.objectives[0];instruct(`Lesson ${mm.lesson}, ${mm.name}. ${o.tip?o.tip+'.':o.name+'.'}`);}
 $('mission-pay').textContent=missionPayLine(career,mm,flight.type.id);missionNewRatings=[];
 const dest=missionDestination(mm);if(dest){const o=[...mm.objectives].reverse().find(x=>x.kind==='land'||x.kind==='divert');selection.select(dest.id,o.runway??undefined);}
 missionMarkers.show(mm);
 flightMaxAlt=flight.state.position.y;flightLandings=0;flightBestSink=null;flightTrail.length=0;trailOrigin.copy(flight.state.position);trailClock=0;
 paused=false;lastCrash=false;initialCamera=true;sceneDirty=true;missionResultShown=false;missionRecorded=false;missionSettlement=null;missionPromotion=null;dailyRecord=null;lastMissionEvent=null;clearControls();closeHeadingSelect();
 $('pause-overlay').hidden=$('crash-overlay').hidden=$('landing-result').hidden=true;
 $('pause-btn').setAttribute('aria-label','Pause flight');iconButton('pause-btn','pause');
 settings.showHud=true;applyDisplay();saveSettings();setMissionCollapsed(false);
 updateAssist();updateLandingUI();announceAirport();
 toast(`${mm.name} · ${mm.objectives[0].name}`,'',mm.start.kind==='runway'?'Full power to take off':missionRun.assist?'Assist holds you level · steer to take control':'You have control');return true;
}
// Crosswind practice words: whole degrees and knots, and the side a crab or offset is on.
const knots=v=>Math.round(Math.abs(v)*1.94384),wholeDegrees=r=>Math.round(Math.abs(r)*180/Math.PI);
// Fixed-wing phones fly with the touch yoke alone: no rudder buttons, so crosswind words name a bank.
const touchYoke=()=>$('touch-yoke').offsetParent!==null;
function updateLandingUI(){
 const underway=landing.status!=='idle',s=flight.state,f=landing.field,racing=course.status!=='idle',practicing=activities.kind==='crosswind',recovering=activities.kind==='recovery',missioning=activities.kind==='mission';
 if(dailyRunning&&!(missioning&&missionRun.mission.id===daily.mission.id))endDaily();
 updateWeatherPanel();
 // landing-mode is the mission card layout, shared by the landing mission, the checkpoint course and catalog missions.
 document.body.classList.toggle('landing-mode',underway||racing||recovering||missioning);
 document.body.classList.toggle('course-mode',racing);
 document.body.classList.toggle('recovery-mode',recovering);
 document.body.classList.toggle('mission-mode',missioning);
 document.body.classList.toggle('landing-finished',activities.finished);
 $('flight-mode').textContent=missioning?(dailyRunning?'Daily challenge':MISSION_KINDS[missionRun.mission.kind].label):recovering?'Stall recovery':practicing?'Crosswind practice':underway?'Landing mission':racing?'Checkpoint course':'Free flight';
 document.querySelector('.map-explore').textContent=missioning?'Mission':recovering?'Stall recovery':practicing?`Crosswind · runway ${f.runway}`:underway?`Landing · runway ${f.runway}`:racing?'Checkpoint course':'Free exploration';
 $('mission-title').textContent=missioning?missionRun.mission.name:recovering?'Mira T2 · stall recovery':underway?`${f.name} · ${f.runway}`:racing?course.course.name:'The Swiss Alps';
 $('landing-guidance').hidden=!underway;$('course-guidance').hidden=!racing;$('recovery-guidance').hidden=!recovering;$('mission-guidance').hidden=!missioning;$('mission-pay').hidden=!missioning;
 $('landing-entry').hidden=$('course-entry').hidden=$('crosswind-entry').hidden=$('recovery-entry').hidden=$('missions-entry').hidden=$('daily-entry').hidden=underway||racing||recovering||missioning;
 landingCues.show(landing.active,landing.profile?.helicopter,landing.profile?.clearance);
 courseGates.update(racing,course.next);missionMarkers.update(missioning,missionRun.next);if(!missioning&&ghostMesh&&ghostMesh.visible){ghostMesh.visible=false;ghostTrail.visible=false;}
 if(!missioning&&$('mission-guidance').classList.contains('emergency'))$('mission-guidance').classList.remove('emergency');
 if(!missioning&&rivalMeshes.some(m=>m.group.visible)){for(const m of rivalMeshes)m.group.visible=false;$('mission-race').hidden=true;}
 if(!missioning&&!$('landing-result-next').hidden)$('landing-result-next').hidden=true;
 if(!missioning&&!$('landing-result-mission').hidden){$('landing-result-mission').hidden=true;$('landing-result').classList.remove('with-card');}
 if(missioning)return updateMissionUI();
 if(recovering)return updateRecoveryUI();
 if(racing)return updateCourseUI();
 if(!underway)return;
 const p=landing.profile,g=landing.guidance(s),h=p.helicopter,rollout=landing.phase==='rollout';
 $('landing-phase').textContent=rollout?'Touchdown · controlled rollout':h?`Precision landing · fixed ${p.contact}`:`Final runway ${f.runway} · ${g.distance>0?(g.distance/1000).toFixed(2)+' km to threshold':'over runway'}`;
 $('landing-speed').textContent=rollout?'Below 6 kt':h?`Below ${Math.round(p.maxSpeed*1.94384)} kt`:`${Math.round(p.speed*1.94384)} kt`;
 $('landing-path-label').textContent=rollout?'Runway left':h?'Height above runway':'Glide path';
 $('landing-path').textContent=rollout?`${Math.round(g.remaining)} m`:h?`${Math.max(0,Math.round(g.height*3.28084))} ft`:Math.abs(g.pathError)<4?'On path':`${Math.round(Math.abs(g.pathError)*3.28084)} ft ${g.pathError>0?'high':'low'}`;
 let cue=rollout?(h?'Lower collective · stay settled':'Idle power · hold B to brake · keep straight with Q / E'):h?`Ease down with collective; ${Math.round(p.throttle*100)}% holds a hover.`:g.height<8?'Flare gently with S · reduce power with Ctrl':'Follow the chartreuse cues · small pitch corrections.';
 if(!rollout&&Math.abs(g.cross)>8)cue=`${Math.round(Math.abs(g.cross))} m ${g.cross>0?'right':'left'} of centre · correct gently`;
 else if(!rollout&&g.alignment>12)cue=`Align with runway ${f.runway} · heading ${headingDegrees(f.heading)}°`;
 else if(!rollout&&!h&&(s.speed<p.speedMin||s.speed>p.speedMax))cue=s.speed>p.speedMax?'Too fast · ease power down with Ctrl':'Too slow · add power with Shift';
 if(practicing&&!rollout&&!landing.finished){
  // Crosswind cues come from the actual drift over the ground (the flight-path marker's track), not from a model of it;
  // fixed-wing phones (touch yoke, no rudder buttons) get bank and wings-level wording (src/crosswind-practice.js).
  const x=practice.guidance(s,groundTrack(s,flight.type));
  cue=practiceCue({height:g.height,alignment:g.alignment*Math.PI/180,crab:x.crab,drift:x.drift,cross:g.cross,side:practiceBrief(flight.type).side,rudder:!touchYoke()})??cue;
 }
 $('landing-cue').textContent=cue;
 $('landing-objective').textContent=rollout?`Stay on runway · ${h?`collective <${Math.round(p.settlePower*100)}%`:'power <20%'} · settle 2 sec (${Math.min(2,landing.stableTime).toFixed(1)}/2)`:`${h?`${capital(p.contact)} fixed`:`${flight.type.fixedGear?'Gear fixed':`Gear ${s.gearDown?'down':'UP'}`} · ${flight.type.noFlaps?'no flaps':`flaps ${s.flaps*15}°`}`} · sink <${Math.round(p.maxSink*196.85)} fpm · alignment ≤12°`;
 if(landing.finished&&!missionResultShown){
  missionResultShown=true;clearControls();clearTimeout(toastTimeout);$('toast').classList.remove('visible');$('pause-overlay').hidden=$('crash-overlay').hidden=true;
  const success=landing.status==='success',t=landing.touchdown;
  $('sim-status').textContent=success?'Landing complete':'Mission ended';
  $('landing-result-status').textContent=practicing?(success?'Crosswind practice complete':'Crosswind practice'):success?'Mission complete':'Try the approach again';
  $('landing-result-title').textContent=success?(practicing?'A crosswind landing.':`Welcome to ${f.name}.`):'Landing not completed.';
  $('landing-result-reason').textContent=(success?(h?`${capital(p.contact)} settled safely in the target box.`:`Safe touchdown and controlled rollout on runway ${f.runway}.`):practicing?`${landing.reason}.`:landing.reason)+(practicing?` ${crosswindAdvice(practice.feedback(),landing,practiceBrief(flight.type).side,{rudder:!touchYoke()})}`:'');
  $('landing-result-metrics').innerHTML=t?`<div><dt>Touchdown sink</dt><dd>${Math.round(t.sink*196.85)} <small>fpm</small></dd></div><div><dt>Alignment</dt><dd>${t.alignment.toFixed(1)}<small>°</small></dd></div><div><dt>Touchdown speed</dt><dd>${Math.round(t.speed*1.94384)} <small>kt</small></dd></div><div><dt>Centreline offset</dt><dd>${Math.abs(t.cross).toFixed(1)} <small>m</small></dd></div>`:'<p>No runway touchdown recorded.</p>';
  if(practicing){const c=practice.feedback().crab,b=practiceBrief(flight.type);$('landing-result-metrics').insertAdjacentHTML('beforeend',`<div><dt>Crab on final</dt><dd>${c===null?'—':`${wholeDegrees(c)}<small>°${wholeDegrees(c)?` ${c>=0?'right':'left'}`:''}</small>`}</dd></div><div><dt>Crosswind</dt><dd>${knots(b.crosswind)} <small>kt from the ${b.side}</small></dd></div>`);}
  $('landing-result-retry').innerHTML=`${practicing?'Retry crosswind practice':'Retry landing'} <i data-lucide="rotate-ccw"></i>`;refreshIcons();
  $('landing-result').hidden=false;$('landing-result-retry').focus();sceneDirty=true;announceAirport();
 }else if(!landing.finished)$('sim-status').textContent=paused?'Simulation paused':practicing?'Crosswind practice · live':'Landing mission · live';
}
// The course card: compact progress and time, the next gate's cue, and a short note when a pass did not count.
let lastCourseEvent=null,courseEventUntil=0,courseEventText='';
const courseEventMessage=e=>({gate:'',missed:`Gate ${e.gate+1} missed · fly through its opening`,backward:`Gate ${e.gate+1} flown backwards · enter from the front`,order:`Gate ${e.gate+1} is out of order · fly gate ${course.next+1} first`,jump:''})[e.type];
function updateCourseUI(){
 const s=flight.state,g=course.guidance(s),total=course.course.gates.length,now=performance.now();
 if(course.event&&course.event!==lastCourseEvent){lastCourseEvent=course.event;const e=course.event;
  if(e.type==='gate'&&course.active)toast(`Gate ${e.gate+1} of ${total} · ${formatCourseTime(e.time)}`);
  courseEventText=courseEventMessage(e);courseEventUntil=courseEventText?now+3500:0;}
 $('course-phase').textContent=course.finished?(course.status==='complete'?'Course complete':'Run ended'):`Gate ${course.next+1} of ${total}${g?` · ${g.distance>=1000?(g.distance/1000).toFixed(1)+' km':Math.round(g.distance/10)*10+' m'}`:''}`;
 const pips=$('course-pips');if(pips.childElementCount!==total)pips.innerHTML='<span></span>'.repeat(total);
 [...pips.children].forEach((p,i)=>{p.className=i<course.next?'done':i===course.next?'next':'';});
 $('course-time').textContent=formatCourseTime(course.elapsed);
 $('course-next').textContent=`${Math.min(course.next+1,total)} / ${total}`;
 let cue='Fly through the chartreuse gate, front to back.';
 if(g){const deg=Math.round(Math.abs(g.relative)*180/Math.PI),feet=Math.round(g.height*3.28084/10)*10;
  if(g.side==='behind')cue=`Gate ${g.number} is behind you · turn back and enter from the front`;
  else if(deg>8)cue=`Turn ${g.relative>0?'right':'left'} ${deg}° toward gate ${g.number}`;
  else if(Math.abs(g.height)>25)cue=`${Math.abs(feet)} ft ${g.height>0?'high · ease the nose down':'low · raise the nose'}`;
  else cue=`Gate ${g.number} straight ahead · hold it steady`;}
 if(now<courseEventUntil)cue=courseEventText;
 $('course-cue').textContent=cue;
 $('course-best-reading').hidden=course.best===null;if(course.best!==null)$('course-best').textContent=formatCourseTime(course.best);
 $('course-objective').textContent=`Gates in order, front to back · pause stops the clock${course.best!==null?` · best ${formatCourseTime(course.best)}`:''}`;
 if(course.finished&&!missionResultShown){
  missionResultShown=true;clearControls();clearTimeout(toastTimeout);$('toast').classList.remove('visible');$('pause-overlay').hidden=$('crash-overlay').hidden=true;
  const done=course.status==='complete',split=course.splits.at(-1);
  $('sim-status').textContent=done?'Course complete':'Run ended';
  $('landing-result-status').textContent=done?(course.newBest?'Course complete · best this session':'Course complete'):'Checkpoint course';
  $('landing-result-title').textContent=done?`${formatCourseTime(course.elapsed)} through ${total} gates.`:'Run not completed.';
  $('landing-result-reason').textContent=done?`${flight.type.name} · ${course.course.name}. Gates counted only in order, through the opening, front to back.`:`${course.reason} after ${course.next} of ${total} gates.${course.next?' Gates already flown are not kept;':''} Retry starts again from the beginning.`;
  $('landing-result-metrics').innerHTML=`<div><dt>Course time</dt><dd>${formatCourseTime(course.elapsed)}</dd></div><div><dt>Gates</dt><dd>${course.next} <small>of ${total}</small></dd></div><div><dt>Best this session</dt><dd>${course.best!==null?formatCourseTime(course.best):'—'}</dd></div><div><dt>${done?'Average speed':'Last gate'}</dt><dd>${done?`${Math.round(course.course.length/course.elapsed*1.94384)} <small>kt</small>`:split!==undefined?formatCourseTime(split):'—'}</dd></div>`;
  $('landing-result-retry').innerHTML='Retry the course <i data-lucide="rotate-ccw"></i>';refreshIcons();
  $('landing-result').hidden=false;$('landing-result-retry').focus();sceneDirty=true;
 }else if(!course.finished)$('sim-status').textContent=paused?'Simulation paused':'Checkpoint course · live';
}
// The catalog mission card (src/mission-screens.js): objective pips, mission time, the next reading, a cue and the objective
// line; each objective passed shows a toast with its split. A finished run records its best and shows the shared result card.
let lastMissionEvent=null,missionEventUntil=0;
function updateMissionUI(){
 const s=flight.state,g=missionRun.guidance(s),now=performance.now();updateGhost();payloadMonitor.update(s,missionRun);renderPayloadRow();updateRaceField(g);
 if(missionRun.event&&missionRun.event!==lastMissionEvent){lastMissionEvent=missionRun.event;const e=missionRun.event;
  if(e.type==='objective'&&missionRun.active){const gs=missionRun.ghost?.splits[e.index];toast(`${e.name} · ${formatMissionTime(e.time)}${gs!==undefined?` · ${splitText(e.time-gs)} vs your best`:''}`,'',`Next: ${missionRun.objective?.name??''}`);const o=missionRun.objective;if(o)instruct(`Good. Now: ${o.name.toLowerCase()}${o.tip?`. ${o.tip}`:''}.`);}
  else if(e.type==='reset')instruct('Out of the band. Settle it and we go again.');
  else if(e.type==='missed')instruct('Missed it. Line up again and fly through the opening.');
  else if(e.type==='emergency'){systems.fail(e.failure,e.cause);const dv=missionRun.mission.objectives.find(o=>o.kind==='divert');emergencyDivert=dv?nearestAirport(dv.airports,s.position):null;
   const fieldRec=emergencyDivert?resolveAirport(emergencyDivert).field:null;atc.declare({field:fieldRec,failure:e.label,pob:1+(payloadMonitor.payload?.count??0),type:flight.type,state:s,wind:flight.windSnapshot().config},s.flightTime);
   $('mission-guidance').classList.add('emergency');toast(`MAYDAY · ${e.label}`,'',e.warning||'Declare on the radio: press X');}
  missionEventUntil=['missed','backward','figure-reset'].includes(e.type)?now+3500:0;}
 if(now>=missionEventUntil)missionRun.eventShown=missionRun.event;
 const v=missionCardView(missionRun,g,s);
 $('mission-phase').textContent=v.phase;const pips=$('mission-pips');if(pips.childElementCount!==v.pips.length)pips.innerHTML='<span></span>'.repeat(v.pips.length);[...pips.children].forEach((p,i)=>p.className=v.pips[i]);
 $('mission-time').textContent=v.time;$('mission-next-label').textContent=v.nextLabel;$('mission-next').textContent=v.nextValue;$('mission-cue').textContent=v.cue;$('mission-objective').textContent=v.objective;
 if(!missionRun.finished){$('sim-status').textContent=paused?'Simulation paused':`${v.mode} · live`;return;}
 if(missionResultShown)return;
 missionResultShown=true;clearControls();clearTimeout(toastTimeout);$('toast').classList.remove('visible');$('pause-overlay').hidden=$('crash-overlay').hidden=true;
 if(dailyRunning&&!dailyRecord){dailyRecord=recordDaily(dailyRecords,daily.key,daily.mission.id,missionRun.status==='complete'?missionRun.result:null);dailyRecords=dailyRecord.records;saveDaily(dailyRecords);}
 if(missionRun.status==='complete'&&!missionRecorded){missionRecorded=true;const rankBefore=careerView(career,missionProgress).rank.id,progressWas=missionProgress;const r=recordMission(missionProgress,missionRun.mission.id,missionRun.result);missionProgress=r.progress;saveProgress(missionProgress);missionRun.result.newBest=r.improved;missionRun.result.vsBest=missionRun.ghost?missionRun.result.time-missionRun.ghost.time:null;const gg=recordGhost(ghosts,makeGhost(missionRun,flight.type.id));if(gg.replaced){ghosts=gg.ghosts;saveGhosts(ghosts);missionRun.result.ghostSaved=true;}
  missionRun.result.payload=payloadMonitor.snapshot();{const rs=raceRivals?standings(raceRivals,missionRun):null;missionRun.result.race=rs?{position:rs.position,of:rs.of}:null;}const st=settleMission(career,missionRun.mission,missionRun.result,flight.type.id);career=st.career;saveCareer(career);missionSettlement=st;if(isCharter(missionRun.mission.id)){charterState=recordCharter(charterState,missionRun.mission.id,missionRun.result,st.pay);saveCharters(charterState);}const v=careerView(career,missionProgress);missionPromotion=v.rank.id!==rankBefore?v.rank:null;missionNewRatings=newRatings(progressWas,missionProgress);}
 const r=missionResultView(missionRun,flight.type,missionProgress);
 const pay=resultPayView(missionSettlement,missionRun.mission,flight.type.id);if(pay){r.reason+=` ${pay.text}`;r.metrics.push(pay.metric);}if(pay&&!missionSettlement?.familiarisation){const pl=payloadPayLine(missionRun.result);if(pl)r.reason+=` ${pl}`;const rl=racePayLine(missionRun.result);if(rl)r.reason+=` ${rl}`;}
 if(missionRun.result?.race){const rc=missionRun.result.race;r.metrics.splice(1,0,['Finish',ordinal(rc.position),`of ${rc.of}`]);if(rc.position===1)r.status=`${r.status} · won`;}
 if(dailyRunning&&dailyRecord){const dv=dailyResultView(dailyView(dailyRecords,daily.key),dailyRecord);r.status=dv.status;r.reason+=` ${dv.text}`;}
 if(missionPromotion){r.status=`Promoted · ${missionPromotion.title}`;r.reason+=` Your rank is now ${missionPromotion.title}.`;}
 $('sim-status').textContent=missionRun.status==='complete'?'Mission complete':'Mission ended';
 const nx=$('landing-result-next');nx.hidden=!r.next;if(r.next){nx.innerHTML=`Next ${r.next.kind==='Flight school lesson'?'lesson':'mission'} · ${r.next.label} <i data-lucide="arrow-up-right"></i>`;nx.onclick=()=>{const mm=missionById(r.next.id);if(!catalogAvailability(mm,flight.type).available)setAircraft(mm.aircraft.recommended);startMission(mm.id);};}
 $('landing-result-status').textContent=r.status;$('landing-result-title').innerHTML=`${r.title}${r.stars?` ${starsMarkup(r.stars)}`:''}`;$('landing-result-reason').textContent=r.reason;
 $('landing-result-metrics').innerHTML=r.metrics.map(([l,v,u])=>`<div><dt>${l}</dt><dd>${v}${u?` <small>${u}</small>`:''}</dd></div>`).join('');
 const pr=$('landing-result-promotion'),prHtml=promotionMarkup(missionPromotion,missionNewRatings);pr.hidden=!prHtml;pr.innerHTML=prHtml;
 const db=$('landing-result-debrief');db.hidden=!r.debrief?.length;if(r.debrief?.length)db.innerHTML=r.debrief.map(e=>`<li class="${e.failed?'failed':'done'}"><i data-lucide="${e.failed?'x':'check'}"></i><span>${e.name}</span><small>${formatMissionTime(e.time)}${e.note?` · ${e.note}`:''}</small></li>`).join('');
 const rv=$('landing-result-reviews'),pv=payloadResultView(payloadMonitor,missionRun);rv.hidden=!pv;if(pv)rv.innerHTML=`<div class="reviews-head"><span>${pv.title}</span><strong aria-label="${pv.rating} of 5 stars">${'★'.repeat(pv.rating)}${'☆'.repeat(5-pv.rating)}</strong></div><p>${pv.line}</p>${pv.reviews.map(x=>`<blockquote><b>${x.name}</b><span>${x.starsText}</span>${x.text}</blockquote>`).join('')}`;
 if(missionRun.mission.kind==='lesson')instruct(missionRun.status==='complete'?`${missionRun.result.stars===3?'A distinction':missionRun.result.stars===2?'A merit':'Passed'}. ${r.next?`Next time: ${r.next.label}.`:'That was the last lesson: you have graduated.'}`:`Not this time: ${missionRun.reason.toLowerCase()}. Fly it again when you are ready.`);
 restoreMissionWind();
 $('landing-result-retry').innerHTML=`${r.retryLabel} <i data-lucide="rotate-ccw"></i>`;refreshIcons();
 showResultCard();
 $('landing-result').hidden=false;$('landing-result-retry').focus();sceneDirty=true;
 if(resultInfo)debrief.show(debriefData({info:resultInfo,mission:missionRun.mission,report:r.debrief??[],total:missionRun.snapshot().total??(r.debrief??[]).length,next:r.next&&{label:r.next.label,lesson:r.next.kind==='Flight school lesson'},retryLabel:r.retryLabel,promotion:prHtml||'',reviews:pv||null,replay:replay.available()}),$('landing-result'));debriefBackdrop();
}
// The mission debrief (src/debrief.js): the end of a mission fills the screen in place of the result panel, whose
// buttons it presses and whose hiding closes it.
// Behind it the flight replays (src/replay-mode.js, ambient): the last 45 s on a loop, the cameras cutting between
// flyby, chase, tower and a slow orbit; it stops before any way on, which restores the flight as it was.
function debriefBackdrop(){if(debrief.isOpen()&&!replay.active&&replay.available()&&!photoMode.active)replay.open({from:'end',ambient:true});}
const debrief=createDebrief(document.querySelector('.flight-stage'),{closed:()=>{if(replay.ambient)replay.close();},backdrop:()=>replay.ambient?{camera:replay.camera}:null,retry:()=>$('landing-result-retry').click(),next:()=>$('landing-result-next').click(),replay:()=>$('landing-result-replay').click(),share:()=>$('landing-result-share').click(),exit:()=>$('landing-result-exit').click()});
// The result card (src/result-card.js): the flight's last frame is kept the moment the mission ends, the card is painted on the
// panel's canvas, and Save & share bakes the same drawing into a 1200 × 675 PNG for the share sheet (src/share-sheet.js).
let resultFrame=null,resultInfo=null;
function keepResultFrame(){const src=renderer.domElement;if(!src.width||!src.height)return null;const k=Math.min(1,RESULT_CARD.width/src.width),c=document.createElement('canvas');c.width=Math.max(1,Math.round(src.width*k));c.height=Math.max(1,Math.round(src.height*k));try{c.getContext('2d').drawImage(src,0,0,c.width,c.height);}catch{return null;}return c;}
function showResultCard(){resultFrame=keepResultFrame();resultInfo=resultCardInfo(missionRun,flight.type,{settlement:missionSettlement,career,progress:missionProgress,daily:dailyRunning});
 const canvas=$('landing-result-card');canvas.width=RESULT_CARD.width;canvas.height=RESULT_CARD.height;drawResultCard(canvas.getContext('2d'),canvas.width,canvas.height,resultInfo,resultFrame);
 $('landing-result-replay').hidden=!replay.available();$('landing-result-mission').hidden=false;$('landing-result').classList.add('with-card');}
async function shareResultCard(){if(!resultInfo)return null;const c=document.createElement('canvas');c.width=RESULT_CARD.width;c.height=RESULT_CARD.height;drawResultCard(c.getContext('2d'),c.width,c.height,resultInfo,resultFrame);
 const blob=await new Promise(res=>c.toBlob(res,'image/png'));if(!blob)return null;const name=resultCardFileName(resultInfo);
 shareSheet.show({blob,name,width:c.width,height:c.height,title:resultInfo.done?`${resultInfo.name}: ${resultInfo.score.toLocaleString('en')} points`:resultInfo.name,meta:`${c.width} × ${c.height} · ${(blob.size/1024).toFixed(0)} kB PNG · ${resultInfo.verdict}`,text:resultShareText(resultInfo),close:()=>$('landing-result-share').focus({preventScroll:true})});
 return {name,size:blob.size};}
$('landing-result-share').onclick=()=>{shareResultCard();};
$('landing-result-replay').onclick=()=>{if(!replay.available()){toast('Nothing to replay yet');return;}if(replay.ambient)replay.close();replay.open({from:'end'});};
// Same mission card and quiet result surface; the measurements describe only what the controller observed.
function updateRecoveryUI(){
 const s=flight.state,r=RECOVERY,at=recovery.snapshot(),result=at.result;
 $('recovery-phase').textContent=at.phase==='slow'?'1 / 3 · Slow until the STALL warning':at.phase==='recover'?'2 / 3 · Lower nose and add power':'3 / 3 · Level out and hold steady';
 $('recovery-stable').textContent=`${Math.min(r.stableSeconds,at.stableTime).toFixed(1)} / 3 s`;
 $('recovery-cue').textContent=recovery.guidance(s,{touch:touchYoke()});
 const pitch=s.pitch*180/Math.PI;
 $('recovery-objective').textContent=`Nose ${pitch<-.5?'−':pitch>.5?'+':''}${Math.abs(pitch).toFixed(0)}° · power ${Math.round(s.throttle*100)}% · ${at.heightLost===null?'no stall yet':`${Math.round(at.heightLost*3.28084)} ft lost`}`;
 if(!recovery.finished){$('sim-status').textContent=paused?'Simulation paused':'Stall recovery · live';return;}
 if(missionResultShown)return;
 missionResultShown=true;clearControls();clearTimeout(toastTimeout);$('toast').classList.remove('visible');$('pause-overlay').hidden=$('crash-overlay').hidden=true;
 const success=recovery.status==='success';
 $('sim-status').textContent=success?'Recovery complete':'Attempt ended';
 $('landing-result-status').textContent='Mira T2 · stall recovery';
 $('landing-result-title').textContent=success?'Stable flight regained.':'Try the recovery again.';
 $('landing-result-reason').textContent=success?'A stall was recorded, followed by a lower nose attitude, added power and 3 seconds within the speed, attitude and vertical-speed targets in manual flight.':`${recovery.reason}. Retry begins wings level in the same calm setup.`;
 $('landing-result-metrics').innerHTML=`<div><dt>Stall to stable flight</dt><dd>${result.recoveryTime===null?'—':`${result.recoveryTime.toFixed(1)} <small>s</small>`}</dd></div><div><dt>Height lost after stall</dt><dd>${result.heightLost===null?'—':`${Math.round(result.heightLost*3.28084)} <small>ft</small>`}</dd></div><div><dt>Final airspeed</dt><dd>${Math.round(result.speed*1.94384)} <small>kt</small></dd></div><div><dt>Recorded stall</dt><dd>${at.stall?`${Math.round(at.stall.speed*1.94384)} <small>kt</small>`:'Not recorded'}</dd></div>`;
 $('landing-result-retry').innerHTML='Retry stall recovery <i data-lucide="rotate-ccw"></i>';refreshIcons();
 $('landing-result').hidden=false;$('landing-result-retry').focus();sceneDirty=true;
}
function updateAssist(){const a=flight.state.autopilot;document.querySelector('.mission-action').classList.toggle('manual',!a);document.querySelector('.mission-action').classList.toggle('rotorcraft',!!flight.type.flight.rotorcraft);$('assist-status').textContent=a?(flight.type.flight.rotorcraft?'Hover hold':flight.state.headingHold?`Assist · heading ${bugText(flight.state.selectedHeading)}°`:'Flight assist enabled'):'Manual flight';$('take-control').innerHTML=`${a?'Take control':'Enable assist'} <i data-lucide="arrow-up-right"></i>`;refreshIcons();}
function toggleAssist(){if(activities.finished)return;if(autopilot.engaged)autopilot.disengage('off');flight.toggleAutopilot();updateAssist();toast(flight.state.autopilot?(flight.type.flight.rotorcraft?'Hover hold · braking to hold position, altitude and heading':'Flight assist on · holding altitude and heading'):(flight.type.flight.rotorcraft?'Manual flight · cyclic to move, collective to climb or descend':'You have control · W/S to pitch, A/D to bank'));}
// Heading select (src/flight.js setHeadingTarget): a heading bug on the heading instrument and a compact selector above the
// strip. Choosing a value never steers; Hold heading engages assist on it, and with assist already on a new value retargets it
// at the held altitude. Space keeps capturing the heading flown now. Fixed-wing only; restarts and new starts clear it.
const headingSelect=$('heading-select'),headingBug=$('heading-bug'),headingInput=$('heading-input');let headingView='',bugPointer='';
const bugText=h=>h===null||h===undefined?'---':String(h).padStart(3,'0');
const currentHeading=()=>Math.round(flight.state.heading*180/Math.PI)%360;
function headingError(message){$('heading-select-state').textContent=message;$('heading-select-state').parentElement.classList.toggle('error',!!message);headingInput.parentElement.classList.toggle('invalid',!!message);headingView='';}
function selectHeading(value){
 const h=flight.setHeadingTarget(value);
 if(h===null){headingError('Enter a heading from 000 to 360');headingInput.value=bugText(flight.state.selectedHeading).replace('---','');headingInput.select();return null;}
 headingError('');headingInput.value=bugText(h);updateHeadingBug();return h;
}
function stepHeading(delta){selectHeading((flight.state.selectedHeading??currentHeading())+delta);}
function placeHeadingSelect(){
 if(headingSelect.hidden||innerWidth<=550){headingSelect.style.left='';return;}
 const strip=document.querySelector('.instruments'),cell=$('heading-instrument');
 headingSelect.style.left=`${THREE.MathUtils.clamp(cell.offsetLeft+cell.offsetWidth/2-headingSelect.offsetWidth/2,0,strip.clientWidth-headingSelect.offsetWidth)}px`;
}
function openHeadingSelect(){
 if(!hasHeadingSelect(flight.type))return;
 // Held flight keys are released first: nothing typed or tapped in here reaches the flight controls.
 clearControls();altitudeControls?.close();headingSelect.hidden=false;headingBug.setAttribute('aria-expanded','true');headingError('');headingInput.value=bugText(flight.state.selectedHeading).replace('---','');
 placeHeadingSelect();updateHeadingBug(true);
 // A tap opens on the step buttons without raising the on-screen keyboard; keyboard and mouse land in the field.
 if(bugPointer==='touch')headingSelect.focus({preventScroll:true});else{headingInput.focus({preventScroll:true});headingInput.select();}
}
function closeHeadingSelect(refocus=false){
 if(headingSelect.hidden)return;const inside=headingSelect.contains(document.activeElement);
 headingSelect.hidden=true;headingBug.setAttribute('aria-expanded','false');if(refocus||inside)headingBug.focus({preventScroll:true});
}
function holdHeading(){
 const s=flight.state;
 if(s.selectedHeading===null){headingError('Choose a heading first');return;}
 if(!flight.holdSelectedHeading()){toast(s.crashed?'Flight ended · restart to fly again':'On the ground · Hold heading works once airborne');return;}
 updateAssist();updateHeadingBug(true);
 toast(`Flight assist on · ${flight.recovering?'levelling first, then turning':'turning'} to ${bugText(s.selectedHeading)}° and holding altitude`);
}
function updateHeadingBug(force=false){
 const s=flight.state,fixed=hasHeadingSelect(flight.type),active=fixed&&s.autopilot&&s.headingHold,sel=s.selectedHeading,now=currentHeading();
 const blocked=sel===null||s.grounded||s.crashed||activities.finished;
 const key=[fixed,active,sel,now,blocked,s.grounded].join();if(!force&&key===headingView)return;
 const was=headingView.split(',')[1];headingView=key;
 $('heading-instrument').classList.toggle('rotorcraft-heading',!fixed);if(!fixed)closeHeadingSelect();
 $('heading-bug-value').textContent=`${bugText(sel)}${sel===null?'':'°'}`;headingBug.classList.toggle('selected',sel!==null);headingBug.classList.toggle('active',active);
 headingBug.setAttribute('aria-label',sel===null?'Selected heading: none. Choose a heading':`Selected heading ${bugText(sel)} degrees, ${active?'held by flight assist':'not held'}. Change heading`);
 $('heading-select-now').textContent=`Now ${bugText(now)}°`;
 if(!$('heading-select-state').parentElement.classList.contains('error'))$('heading-select-state').textContent=sel===null?'No heading selected':active?`Assist holding ${bugText(sel)}°`:s.grounded?'Selected · hold once airborne':'Selected · not held';
 if(sel!==null)headingInput.setAttribute('aria-valuenow',sel);else headingInput.removeAttribute('aria-valuenow');
 headingInput.setAttribute('aria-valuetext',sel===null?'none':`${bugText(sel)} degrees`);
 if(document.activeElement!==headingInput)headingInput.value=bugText(sel).replace('---','');
 const hold=$('heading-hold');hold.disabled=!active&&blocked;hold.classList.toggle('active',active);hold.setAttribute('aria-pressed',active);hold.textContent=active?`Holding ${bugText(sel)}°`:'Hold heading';
 if(String(active)!==was)updateAssist();
}
headingBug.addEventListener('pointerdown',e=>{bugPointer=e.pointerType;});// Space and Enter on the focused chip activate it natively (Space on its keyup) and stop here, so they never reach the
// window's Space = assist shortcut or its preventDefault; the key release still passes. Other flight keys behave as on
// any focused button.
headingBug.addEventListener('keydown',e=>{bugPointer='';if(e.code==='Space'||e.key===' '||e.key==='Enter')e.stopPropagation();});
headingBug.onclick=()=>headingSelect.hidden?openHeadingSelect():closeHeadingSelect(true);
$('heading-select-close').onclick=()=>closeHeadingSelect(true);$('heading-sync').onclick=()=>selectHeading(currentHeading());$('heading-hold').onclick=holdHeading;
headingSelect.querySelectorAll('[data-heading-step]').forEach(b=>b.onclick=()=>stepHeading(Number(b.dataset.headingStep)));
// Keys typed here edit the heading and never fly: no flight key, Space or shortcut reaches the window handler.
// Key releases still pass, so a key held before the selector opened is never left stuck down.
headingSelect.addEventListener('keydown',e=>{
 e.stopPropagation();
 if(e.key==='Escape'){e.preventDefault();closeHeadingSelect(true);return;}
 if(e.target!==headingInput)return;
 const step={ArrowUp:1,ArrowDown:-1,PageUp:10,PageDown:-10}[e.key];
 if(step){e.preventDefault();stepHeading(e.shiftKey&&Math.abs(step)===1?step*10:step);headingInput.select();}
 else if(e.key==='Enter'){e.preventDefault();selectHeading(headingInput.value);}
});
headingInput.addEventListener('change',()=>{if(headingInput.value.trim()!==bugText(flight.state.selectedHeading))selectHeading(headingInput.value);});
headingInput.addEventListener('input',()=>headingError(''));
document.addEventListener('pointerdown',e=>{if(!headingSelect.hidden&&!headingSelect.contains(e.target)&&!headingBug.contains(e.target))closeHeadingSelect();},true);
window.addEventListener('resize',placeHeadingSelect);
altitudeControls=createAltitudeReminderUI({monitor:altitudeReminder,getState:()=>flight.state,finished:()=>activities.finished,clearControls,closeHeading:closeHeadingSelect,units:()=>settings.units});
function setView(value,notify=true){sceneDirty=true;view=value;settings.camera=value;saveSettings();aircraft.setCockpit(view==='cockpit');if(cockpit){cockpit.visible=view==='cockpit';attachExterior(cockpit);}recentreHead();$('camera-label').textContent=({chase:'Chase camera',cockpit:'Cockpit view',orbit:'Orbit camera'})[view];initialCamera=true;if(notify)toast(`${$('camera-label').textContent}${view==='orbit'?' · drag to look around':view==='cockpit'?' · drag to look around, wheel to zoom':''}`);}
function cycleView(){const views=['chase','cockpit','orbit'];setView(views[(views.indexOf(view)+1)%views.length]);}
// Map and HUD toggles follow the map, whose height grows with its rows: a row over its top-right corner when the
// weather panel leaves room, otherwise a column beside its top-left. Phones and a hidden map keep the stylesheet's place.
function placeRightTools(){const tools=document.querySelector('.right-tools'),map=$('map-panel'),stage=document.querySelector('.flight-stage'),env=document.querySelector('.environment-panel');if(!tools||!stage)return;
 const clear=()=>{tools.classList.remove('above-map','beside-map');tools.style.top=tools.style.right=tools.style.bottom='';};
 if(globalThis.matchMedia?.('(max-width: 550px)').matches||!map.offsetHeight){clear();return;}
 const st=stage.getBoundingClientRect(),m=map.getBoundingClientRect(),e=env?.offsetHeight?env.getBoundingClientRect():null,size=37,gap=8;
 const rowTop=m.top-st.top-gap-size,above=rowTop>=(e?e.bottom-st.top+gap:gap);
 tools.classList.toggle('above-map',above);tools.classList.toggle('beside-map',!above);tools.style.bottom='auto';
 tools.style.top=`${Math.round(above?rowTop:m.top-st.top)}px`;tools.style.right=`${Math.round(above?st.right-m.right:st.right-m.left+gap)}px`;}
function toggleMap(){settings.showMap=!settings.showMap;applyDisplay();saveSettings();drawMap();}
// Display preferences hide panels but never the stall, terrain and gear warnings, nor a mission card underway.
// While any of them is hidden a restore button stays on screen; it and H show everything again (toggleDisplay).
function applyDisplay(){
 if(!settings.showHud||!settings.showInstruments)altitudeControls?.close();
 const c=document.body.classList;if(c.contains('glass-hud')!==!!settings.glassHud){c.toggle('glass-hud',!!settings.glassHud);requestAnimationFrame(()=>resize());}c.toggle('hud-minimal',!!settings.glassHud&&settings.hudMode==='minimal');c.toggle('hud-clean',!!settings.glassHud&&settings.hudMode==='clean');c.toggle('hide-hud',!settings.showHud);c.toggle('hide-instruments',!settings.showInstruments);c.toggle('hide-hints',!settings.showHints);c.toggle('hide-crosshair',!settings.showCrosshair);
 $('map-panel').hidden=!settings.showMap;$('restore-hud').hidden=!anyDisplayHidden(settings);$('restore-hud').classList.toggle('partial',settings.showHud);placeRightTools();placeRestore();sceneDirty=true;
}
// With the flight panels shown, the restore button sits beside the map and HUD tools, wherever the layout puts them.
function placeRestore(){
 const r=$('restore-hud');if(r.hidden||!settings.showHud){r.style.top=r.style.right='';return;}
 const tools=document.querySelector('.right-tools').getBoundingClientRect(),stage=document.querySelector('.flight-stage').getBoundingClientRect();
 r.style.top=`${tools.top-stage.top}px`;r.style.right=`${stage.right-tools.left+8}px`;
}
function toggleHud(){Object.assign(settings,toggleDisplay(settings));applyDisplay();saveSettings();drawMap();}
// With the glass HUD on a desktop screen, H cycles full → minimal (instruments only) → clean (nothing, for photos).
const glassScreen=()=>settings.glassHud&&globalThis.matchMedia?.('(min-width: 551px)').matches;
function cycleHudMode(){settings.hudMode=nextHudMode(settings.hudMode);applyDisplay();saveSettings();drawMap();glassHud.showMode(settings.hudMode,{full:'H · minimal',minimal:'H · clean view',clean:'H · full HUD'}[settings.hudMode]);}
function gear(){if(flight.type.flight.rotorcraft||flight.type.fixedGear){toast(flight.type.fixedGear?'Fixed landing gear · always down':wheeled(flight.type)?'Fixed wheeled landing gear · always down':'Fixed landing skids · always down');return;}sceneDirty=true;flight.toggleGear();toast(`Landing gear ${flight.state.gearDown?'down':'retracted'}`);}
// Pitch trim survives pauses, dialogs and released keys; restarts, aircraft changes and new starts reset it (flight.reset).
// Tenths of a degree; the flight deck signs it (+ nose up), the phone column and notices say it in words.
const trimTenths=r=>Math.round(Math.abs(r)*1800/Math.PI)/10;
const trimText=r=>{const d=trimTenths(r);return d?`${d.toFixed(1)}° ${r>0?'up':'down'}`:'0.0°';};
const trimSigned=r=>{const d=trimTenths(r);return d?`${r>0?'+':'−'}${d.toFixed(1)}°`:'0.0°';};
const trimSpoken=r=>{const d=trimTenths(r);return d?`${d} degrees nose ${r>0?'up':'down'}`:'neutral';};
function resetTrim(){if(!hasPitchTrim(flight.type)){toast(flight.type.flight.rotorcraft?'No pitch trim on a helicopter':`The ${flight.type.name} holds any attitude hands-off · no trim needed`);return;}flight.state.pitchTrim=0;toast('Pitch trim neutral');}
let lastTrim=null;
function updateTrim(){
 const t=flight.type,on=hasPitchTrim(t),r=flight.state.pitchTrim,key=on?trimText(r):'off';if(key===lastTrim)return;lastTrim=key;
 $('trim-state').textContent=on?trimSigned(r):'N/A';$('touch-trim-state').textContent=key;$('trim-btn').classList.toggle('active',on&&key!=='0.0°');
 const label=on?`Pitch trim ${trimSpoken(r)}. Reset to neutral`:'No pitch trim on this aircraft';$('trim-btn').setAttribute('aria-label',label);$('touch-trim-reset').setAttribute('aria-label',label);
}
function flaps(){if(!systems.flapsWork()){toast('Flaps jammed · the lever does not move');return;}if(flight.type.flight.rotorcraft||flight.type.noFlaps){toast('No flaps on this aircraft');return;}sceneDirty=true;flight.cycleFlaps();toast(`Flaps set to ${flight.state.flaps*15}°`);}
$('pause-btn').onclick=()=>setPaused(!paused);$('resume-btn').onclick=()=>setPaused(false);$('pause-restart').onclick=()=>restart();$('reset-btn').onclick=()=>restart();$('crash-reset').onclick=()=>restart();$('touch-gear').onclick=gear;$('touch-flaps').onclick=flaps;$('coach-skip').onclick=()=>{coach.skip();coachDoneUntil=0;coachShown='';$('coach').hidden=true;};$('crash-practice').onclick=()=>showDialog('landing');$('take-control').onclick=toggleAssist;$('camera-btn').onclick=cycleView;$('map-toggle').onclick=toggleMap;$('map-close').onclick=toggleMap;$('map-framing').onclick=cycleMapFraming;$('map-zoom-in').onclick=()=>zoomMap(1);$('map-zoom-out').onclick=()=>zoomMap(-1);$('map-expand').onclick=()=>showDialog('chart');$('hud-toggle').onclick=toggleHud;$('restore-hud').onclick=toggleHud;$('gear-btn').onclick=gear;$('flaps-btn').onclick=flaps;$('trim-btn').onclick=resetTrim;$('touch-trim-reset').onclick=resetTrim;
$('landing-entry').onclick=()=>showDialog('landing');$('course-entry').onclick=()=>showDialog('course');$('crosswind-entry').onclick=()=>showDialog('crosswind');$('recovery-entry').onclick=()=>showDialog('recovery');
 $('recovery-retry').onclick=startRecovery;$('recovery-cancel').onclick=()=>cancelLanding(true);
$('course-retry').onclick=()=>startCourse();$('course-cancel').onclick=()=>cancelLanding(true);
$('mission-retry').onclick=()=>startMission();$('mission-cancel').onclick=()=>cancelLanding(true);$('missions-entry').onclick=()=>showDialog('missions');$('daily-entry').onclick=()=>showDialog('daily');
$('landing-retry').onclick=()=>activities.kind==='crosswind'?startCrosswind():startLanding();$('landing-result-retry').onclick=()=>({course:startCourse,crosswind:startCrosswind,recovery:startRecovery,mission:()=>startMission()})[activities.kind]?.()??startLanding();
for(const id of ['landing-cancel','landing-result-exit'])$(id).onclick=()=>cancelLanding(true);
// A new landing or course run always opens the card expanded, with its button saying so.
function setMissionCollapsed(collapsed){document.querySelector('.mission-panel').classList.toggle('collapsed',collapsed);iconButton('collapse-mission',collapsed?'plus':'minus');$('collapse-mission').setAttribute('aria-label',collapsed?'Expand flight details':'Collapse flight details');$('collapse-mission').setAttribute('aria-expanded',String(!collapsed));}
$('collapse-mission').onclick=()=>setMissionCollapsed(!document.querySelector('.mission-panel').classList.contains('collapsed'));
$('throttle-slider').addEventListener('input',e=>{flight.state.throttle=Number(e.target.value)/100;if(flight.type.flight.rotorcraft)flight.state.autopilot=false;});
// One audio context, unlocked by a gesture as browsers require. Sound starts off, as before; once the pilot turns
// it on, that choice is saved and resumes at the first tap or key press after a reload.
function updateSoundButton(){iconButton('sound-btn',audio.enabled?'volume-2':'volume-x');$('sound-btn').setAttribute('aria-label',audio.enabled?'Mute flight sound':'Enable flight sound');}
async function setSound(on){settings.muted=!on;saveSettings();if(on&&!audio.enabled)await audio.start();else if(!on&&audio.enabled)audio.toggle();updateSoundButton();return audio.enabled;}
audio.setVolume(settings.volume);
for(const event of ['pointerdown','keydown'])window.addEventListener(event,e=>{if(!settings.muted&&!audio.enabled&&!e.target?.closest?.('#sound-btn,#setting-sound'))audio.start().then(updateSoundButton);},{capture:true});
$('sound-btn').onclick=async()=>{const on=await setSound(!audio.enabled);toast(on?'Flight sound on':'Flight sound off');};
$('fullscreen-btn').onclick=async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen();}catch{toast('Open the preview in its own tab for fullscreen.');}};
document.addEventListener('fullscreenchange',()=>iconButton('fullscreen-btn',document.fullscreenElement?'minimize':'maximize'));
// Photo mode (src/photo-mode.js): the flight holds still without the pause card, the interface steps away, and a
// camera of its own orbits the aircraft. O, the camera button and the glass HUD's camera open it; Esc returns.
let photoPaused=false,photoExposure=renderer.toneMappingExposure;
const photoMode=createPhotoMode(document.querySelector('.flight-stage'),{canvas:renderer.domElement,
 // The shutter draws one frame at least at the screen's own resolution (up to 2×), then hands the quality's ratio back.
 render:()=>{renderer.setPixelRatio(Math.max(qualityRatio(settings.quality),Math.min(2,devicePixelRatio||1),1));updateCamera(0);bloom.render(scene,camera);},
 shot:()=>{resolution.setBase(qualityRatio(settings.quality),settings.quality);sceneDirty=true;},
 radius:()=>aircraftRadius(),baseExposure:()=>photoExposure,info:()=>photoInfo(),setExposure:v=>{renderer.toneMappingExposure=v;sceneDirty=true;},heightAt:world.heightAt,changed:()=>{sceneDirty=true;},
 enter:()=>{photoPaused=paused;photoExposure=renderer.toneMappingExposure;paused=true;clearControls();closeHeadingSelect();altitudeControls?.close();$('pause-overlay').hidden=true;document.body.classList.add('photo-mode');resize();sceneDirty=true;},
 exit:()=>{document.body.classList.remove('photo-mode');if(replay.active)paused=true;else{paused=false;if(photoPaused)setPaused(true);}initialCamera=true;resize();sceneDirty=true;}});
// What the share card says (src/share-card.js): the aircraft, where and when, its readings, and the route so far.
let cardPlaces=null;
function photoInfo(){const s=flight.state,p=s.position,w=weatherData[settings.weather];cardPlaces??=mapPlaces().filter(x=>x.kind!=='region'&&x.kind!=='station');
 return{aircraft:flight.type.name,type:flight.type.type,place:placeLine(cardPlaces,regionOf(p.x,p.z)?.name??'',p.x,p.z),date:new Date(),weather:w?`${w.label} · ${w.time}`:'',
  altitude:p.y,speed:s.airspeed??s.speed??0,heading:s.heading??0,units:settings.units,route:recorder.route(2).filter(r=>!replay.active||r.t<=replay.time+.01).map(r=>({x:r.x,z:r.z})),here:{x:p.x,z:p.z}};}
function openPhotoMode(){if(menuState.open||dialog.open||flight.state.crashed||activities.finished)return;photoMode.open();}
$('photo-btn').onclick=openPhotoMode;
// Replays (src/replay-mode.js): the recorder keeps the last five minutes of flying (src/flight-recorder.js); L, the
// pause card and the crash card play them back under cinematic cameras. The real flight is put back on exit.
const recorder=new FlightRecorder();let replayPaused=false,replayCrashed=false;
const shareSheet=createShareSheet(document.querySelector('.flight-stage'));
const replay=createReplayMode(document.querySelector('.flight-stage'),{recorder,state:()=>flight.state,radius:()=>aircraftRadius(),heightAt:world.heightAt,scene,units:()=>settings.units,
 title:()=>({aircraft:flight.type.name,place:$('mission-title').textContent}),changed:()=>{sceneDirty=true;},photo:()=>photoMode.open(),camera:()=>camera,
 enter:ambient=>{replayPaused=paused;replayCrashed=!$('crash-overlay').hidden;paused=true;clearControls();closeHeadingSelect();altitudeControls?.close();$('pause-overlay').hidden=$('crash-overlay').hidden=true;document.body.classList.add(ambient?'replay-ambient':'replay-mode');resize();sceneDirty=true;},
 exit:ambient=>{document.body.classList.remove('replay-mode','replay-ambient');if(!ambient)setTimeout(debriefBackdrop,0);touchdown.sync(flight.state);paused=false;if(replayCrashed)$('crash-overlay').hidden=false;else if(replayPaused)setPaused(true);initialCamera=true;resize();sceneDirty=true;}});
function openReplay(){if(menuState.open||dialog.open||replay.active||photoMode.active)return;if(!replay.available()){toast('Nothing to replay yet: replays keep the last five minutes of flying');return;}replay.open({from:flight.state.crashed?'end':'start'});}
$('pause-replay').onclick=openReplay;$('crash-replay').onclick=openReplay;
$('nav-flight').onclick=()=>{if($('main-dialog').open)$('main-dialog').close();};

const dialog=$('main-dialog');
let dialogType='', dialogReturnFocus=null, exploreReturn=null;
const paintEditor=createAircraftThemeEditor({renderer,getAircraft:()=>aircraft,getType:()=>flight.type,onChange:()=>{sceneDirty=true;},back:()=>{
 showDialog('explore');
 if(exploreReturn){dialog.scrollTop=exploreReturn.top;dialog.querySelector('.aircraft-options').scrollTop=exploreReturn.roster;}
 $('customize-aircraft').focus({preventScroll:true});
}});
// Native Escape, Done, close and backdrop all restore the launching control and the original pause state.
dialog.addEventListener('close',()=>{if(menuState.open){if(!flight.state.grounded||menuState.parkedAt!==`${selection.id}|${selection.runway}|${flight.type.id}`)parkForMenu();else buildMenuHangar();mainMenu.refresh();}chartReplay=null;paintEditor.unmount();dialogType='';sceneDirty=true;dialogReturnFocus?.focus({preventScroll:true});});
dialog.addEventListener('keydown',event=>{
 if(dialogType!=='appearance')return;
 event.stopPropagation();
 if(event.key!=='Tab')return;
 const items=[...dialog.querySelectorAll('button,input')].filter(el=>!el.disabled&&el.tabIndex>=0),first=items[0],last=items.at(-1);
 if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
});
const dialogHead=title=>`<div class="dialog-head"><h2>${title}</h2><button class="icon-btn" data-close aria-label="Close dialog"><i data-lucide="x"></i></button></div>`;
const toggleMarkup=(id,label,desc,value)=>`<div class="settings-row"><div><strong>${label}</strong><p>${desc}</p></div><button class="toggle" id="${id}" role="switch" aria-label="${label}" aria-checked="${value}"></button></div>`;
// Arrow keys, Home and End move through a radio group by clicking the next choice, as the aircraft roster does.
function radioKeys(selector){dialog.querySelectorAll(selector).forEach(b=>b.onkeydown=e=>{const items=[...dialog.querySelectorAll(selector)].filter(x=>!x.hidden),i=items.indexOf(b),next={ArrowDown:(i+1)%items.length,ArrowRight:(i+1)%items.length,ArrowUp:(i+items.length-1)%items.length,ArrowLeft:(i+items.length-1)%items.length,Home:0,End:items.length-1}[e.key];if(next===undefined)return;e.preventDefault();const key=Object.keys(items[next].dataset)[0],value=items[next].dataset[key];items[next].click();const target=dialog.querySelector(`[data-${key}="${value}"]`);target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'});});}
// Explore filters (src/fleet-filter.js, src/airfield-filter.js), kept for this visit: chips hide rows in place, one visible
// row stays tabbable (the selected one when shown) and the heading counts what is shown.
const exploreFilters={roster:'all',airfield:'all'};
function applyChipFilter(kind,reset){const list=dialog.querySelector(kind==='roster'?'.aircraft-options':'.airport-options');if(!list)return;
 const attr=kind==='roster'?'aircraft':'airport',selected=kind==='roster'?flight.type.id:selection.id,filter=exploreFilters[kind],rows=[...list.querySelectorAll(`[data-${attr}]`)];
 dialog.querySelectorAll(`[data-${kind}-filter]`).forEach(c=>c.setAttribute('aria-pressed',c.dataset[`${kind}Filter`]===filter));
 rows.forEach(r=>{const id=r.dataset[attr];r.hidden=kind==='roster'?!matchesFilter(aircraftType(id),filter):!matchesAirfield(AIRPORTS.find(a=>a.id===id),filter,flight.type.id);r.tabIndex=-1;});
 const shown=rows.filter(r=>!r.hidden);(shown.find(r=>r.dataset[attr]===selected)??shown[0])?.setAttribute('tabindex','0');
 const count=dialog.querySelector(`#${kind}-count`);if(count)count.textContent=filter==='all'?(kind==='roster'?`${rows.length} to fly · scroll to explore`:`${rows.length} fields · fit for the ${flight.type.name}`):`${shown.length} of ${rows.length} shown`;if(reset)list.scrollTop=0;}
const filterChips=(kind,chips)=>{if(!chips.some(c=>c.id===exploreFilters[kind]))exploreFilters[kind]='all';return`<div class="roster-filters" role="group" aria-label="${kind==='roster'?'Show aircraft':'Show airfields'}">${chips.map(f=>`<button data-${kind}-filter="${f.id}" aria-pressed="${f.id===exploreFilters[kind]}">${f.label} <span>${f.count}</span></button>`).join('')}</div>`;};
// Re-render Explore after a choice, keeping the roster scroll, dialog scroll and focus.
function rerenderExplore(focus){const scroll=dialog.querySelector('.aircraft-options')?.scrollTop??0,top=dialog.scrollTop;showDialog('explore');dialog.querySelector('.aircraft-options').scrollTop=scroll;dialog.scrollTop=top;dialog.querySelector(focus)?.focus({preventScroll:true});}
// Runway wind advice (src/runway-wind.js) from the wind the flight is in, for the selected field and runway. The
// band from the last look at the same runway gives the suggestion its hysteresis. Only the pilot's button applies it.
const adviceBands={};
function runwayAdvice(airport=selection.airport,runway=selection.runway){const key=`${airport.id}|${runway}`,a=adviseRunway(airport,runway,activities.pilotWind(flight.windSnapshot().config),flight.type.id,adviceBands[key]);adviceBands[key]=a.band;return a;}
const windArrow=(rotation,cls='')=>`<svg class="wind-arrow ${cls}" viewBox="0 0 16 16" aria-hidden="true" style="transform:rotate(${rotation}rad)"><path d="M8 14.5v-11M4.5 7 8 3l3.5 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function runwayWindMarkup(a){
 const w=a.wind,report=windText(activities.pilotWind(flight.windSnapshot().config)),sel=componentText(a.selected),oth=componentText(a.other),kt=v=>Math.round(Math.abs(v)/KNOT);
 // The diagram is runway-up: a vertical runway bar and the arrow of where the reported wind goes, relative to it.
 const diagram=`<span class="runway-wind-diagram" aria-hidden="true"><i></i>${w.calm?'':windArrow(w.direction+Math.PI-a.heading)}</span>`;
 const lines=w.calm?'<p>No wind: either direction lands and departs the same.</p>':`<p><b>Runway ${a.runway}</b> <span class="wind-${sel.tone}">${sel.text}</span></p><p><b>Runway ${a.reciprocal}</b> <span class="wind-${oth.tone}">${oth.text}</span></p>`;
 const g=a.gust,gust=g&&!w.calm?`<p class="runway-wind-gust">Gusts to ${kt(w.peak)} kt: crosswind up to ${kt(g.crosswind)} kt${g.tailwind>=KNOT?`, tailwind up to ${kt(g.tailwind)} kt`:''} on ${a.runway}.</p>`:'';
 const offer=a.recommended?(a.canApply?`<button class="secondary-btn" data-apply-runway="${a.recommended}">Use runway ${a.recommended} · into wind <i data-lucide="arrow-up-right"></i></button>`:`<p class="runway-wind-gust">The ${flight.type.name} does not suit ${selection.airport.name}, so no runway is suggested here.</p>`):'';
 const strong=a.strong&&!w.calm?`<p class="runway-wind-gust">${flight.type.flight.rotorcraft?'Strong crosswind: a hover drifts downwind, so hold the cyclic into the wind over the spot. Once down, the helicopter stays put.':'Strong crosswind: crab into the wind on final to hold the centreline, then straighten before touchdown. The wheels stop the drift.'}</p>`:'';
 return`<div class="runway-wind ${a.verdict}" role="group" aria-label="Wind for runway ${a.runway}"><div class="runway-wind-head">${diagram}<div><strong>${a.headline}</strong><span>Reported wind ${report==='Calm'?'calm':report} · advice uses the steady wind</span></div></div>${lines}${gust}${strong}${offer}</div>`;
}
const fitText=fit=>fit.rating==='recommended'?fit.reason:fit.rating==='suitable'?'Tight fit · little runway margin':`Not suited · ${fit.reason.toLowerCase()}`;
function airportOption(a){const fit=suitability(a,flight.type.id),on=a.id===selection.id;return`<button class="weather-option airport-option ${on?'selected':''}" role="radio" tabindex="${on?0:-1}" aria-checked="${on}" data-airport="${a.id}"><i data-lucide="map-pin"></i><div><strong>${a.name} <small>${a.ident}</small></strong><span>${region(a.region).name} · ${a.runwayLength.toLocaleString('en')} m ${surfaceName(a)} · ${a.elevation.toLocaleString('en')} m elev.</span><span class="airport-fit ${fit.rating}">${fitText(fit)}</span></div><span></span></button>`;}
function airportDetail(){
 const a=selection.airport,mission=landing.status!=='idle'&&(landing.field.id!==a.id||landing.field.runway!==selection.runway)?`Your ${activities.kind==='crosswind'?'crosswind practice':'landing'} at ${landing.field.name} ${landing.field.runway} continues. `:'';
 return`<div class="airport-detail"><div class="airport-runways" role="radiogroup" aria-label="Runway at ${a.name}">${a.runways.map(r=>{const on=r.designator===selection.runway;return`<button role="radio" aria-checked="${on}" tabindex="${on?0:-1}" data-runway="${r.designator}">Runway ${r.designator} <small>${headingDegrees(r.heading)}°</small></button>`;}).join('')}</div>${runwayWindMarkup(runwayAdvice())}<p>${a.summary} ${a.runwayLength.toLocaleString('en')} × ${a.runwayWidth} m. ${a.caution}</p><p class="dialog-note">${mission}Choosing a field moves nothing: departures and new landing missions start there.</p></div>`;
}
// The navigation chart: a larger map in a dialog (the flight pauses while it is open, as with every dialog).
function chartAirport(a){const on=a.id===navigationDestination(airportState())?.id,sel=a.id===selection.id,{bearing,distance}=bearingDistance(flight.state.position,a);return`<button class="chart-airport ${on?'selected':''}" role="radio" aria-checked="${sel}" tabindex="${sel?0:-1}" data-airport="${a.id}"><span class="chart-ident">${a.ident}</span><span class="chart-name">${a.name}<small>${region(a.region).name}</small></span><span class="chart-vector">${degrees(bearing)}° <small>${formatNM(distance)}</small></span></button>`;}
// A flight from the log shown on the chart (src/flight-log.js routeFraming), for this visit to the chart only.
let chartReplay=null;
function replayFlight(f){const o=flightOutcome(f),css=getComputedStyle(document.documentElement),tone=v=>css.getPropertyValue(v).trim();
 chartReplay={points:f.route,color:o?.tone==='signal'?tone('--accent'):o?.tone==='danger'?tone('--danger'):tone('--foreground'),title:`Showing your ${f.aircraft?aircraftType(f.aircraft).name:'earlier'} flight of ${formatFlightDate(f.date)} · ${(f.distance/1852).toFixed(1)} NM`};
 for(const k of Object.keys(chartFraming))delete chartFraming[k];Object.assign(chartFraming,routeFraming(f.route,ZOOM_SPANS));showDialog('chart');}
function drawChart(){
 if(!chartMap||!dialog.open)return;
 chartMap.draw({...navScene(chartFraming,settings.quality==='low'?20:40),replay:chartReplay}); // The flight is paused under a dialog, so the chart may sample more per update.
 const d=navTarget(),n=navReadout(),scene=activities.kind==='mission'?missionMapScene(missionRun):null;
 const mission=scene?`<p class="chart-mission">${scene.name} · objective ${Math.min(scene.next+1,scene.total)} of ${scene.total}${d?` · ${d.objective?'next':'land at'} ${d.name}`:''}</p>`:d?.mission?`<p class="chart-mission">Landing mission · runway ${d.runway}. ${selection.id!==d.id?`${selection.airport.name} is selected for the next departure or mission.`:''}</p>`:'';
 const html=`<span class="chart-to">${d?`${d.objective?'Next':d.mission?'Landing at':'To'} <strong>${d.name}</strong> <small>${d.ident}</small>`:'No destination'}</span><div class="chart-values"><div><span>Track</span><strong>${n.trackText}</strong></div><div><span>Groundspeed</span><strong>${n.groundSpeedText.replace(/ (kt|km\/h)$/,'')} <small>${unitLabel('speed',settings.units)}</small></strong></div><div><span>Bearing</span><strong>${d?`${n.bearingText}°`:'—'}</strong></div><div><span>Distance</span><strong>${d?n.distanceText.replace(' NM',''):'—'} <small>NM</small></strong></div><div class="chart-ete"><span>Est. time to field</span><strong>${n.ete||'—'}</strong><em>${n.eteReason}</em></div></div>${mission}`;
 if($('chart-readout').innerHTML!==html)$('chart-readout').innerHTML=html;
 dialog.querySelectorAll('[data-framing]').forEach(b=>{const on=b.dataset.framing===chartFraming.framing;b.setAttribute('aria-checked',on);b.tabIndex=on||(chartFraming.framing==='free'&&b.dataset.framing==='route')?0:-1;});
 $('chart-canvas').setAttribute('aria-label',d?`Navigation chart, ${FRAMING_LABELS[chartFraming.framing].toLowerCase()} view. ${d.name} bears ${n.bearingText} degrees, ${n.distanceText.replace('NM','nautical miles')} from the aircraft.`:'Navigation chart');
}
// Approach plates (src/approach-plate.js): the one last opened, or the destination's first ILS.
let plateIdent=null;
const currentPlate=()=>ILS_APPROACHES.find(i=>i.ident===plateIdent)??ILS_APPROACHES.find(i=>i.airport===selection.airport?.id)??ILS_APPROACHES[0];
const plateButton=ils=>{const a=AIRPORTS.find(x=>x.id===ils.airport);return`<button class="plate-link${ils===currentPlate()?' selected':''}" data-plate="${ils.ident}"><strong>${a.name}</strong><span>ILS ${ils.runway} · ${ils.ident} ${ils.freq.toFixed(2)}</span></button>`;};
function setupPlate(){
 const canvas=$('plate-canvas'),ils=currentPlate(),dpr=Math.min(devicePixelRatio||1,2);plateIdent=ils.ident;
 canvas.width=PLATE_SIZE.width*dpr;canvas.height=PLATE_SIZE.height*dpr;
 const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
 // The fonts first, so the figures come out in the chart's faces.
 (document.fonts?.ready??Promise.resolve()).then(()=>{if($('plate-canvas')===canvas)drawPlate(ctx,plateData(ils),world.heightAt);});
}
function setupChart(){
 const canvas=$('chart-canvas');chartMap=new NavigationMap(canvas,{heightAt:world.heightAt,quality:settings.quality});
 if(chartFraming.framing==='free'&&!chartReplay)Object.assign(chartFraming,{framing:'route'});
 const pan=(dx,dy)=>{const v=chartMap.view;if(!v)return;Object.assign(chartFraming,{framing:'free',cx:v.cx+dx*v.mpp,cz:v.cz+dy*v.mpp,zoom:nearestZoom(v.mpp*Math.min(v.width,v.height))});drawChart();};
 const zoom=dir=>{if(chartMap.view){const z=zoomFrom(chartFraming,chartMap.view,dir);Object.assign(chartFraming,z,z.framing==='free'?{}:{cx:undefined,cz:undefined});drawChart();}};
 const choose=id=>{if(id&&selection.select(id)){rerenderChartList(id);}};
 dialog.querySelectorAll('[data-framing]').forEach(b=>b.onclick=()=>{Object.assign(chartFraming,{framing:b.dataset.framing});drawChart();});
 radioKeys('[data-framing]');
 $('chart-zoom-in').onclick=()=>zoom(1);$('chart-zoom-out').onclick=()=>zoom(-1);
 dialog.querySelectorAll('.chart-airports [data-airport]').forEach(b=>b.onclick=()=>choose(b.dataset.airport));radioKeys('.chart-airports [data-airport]');
 let drag=null;
 canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,moved:0};canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;if(drag.moved>4)pan(-dx,-dy);};
 canvas.onpointerup=e=>{if(drag&&drag.moved<=4){const r=canvas.getBoundingClientRect();choose(chartMap.airportAt(e.clientX-r.left,e.clientY-r.top,e.pointerType==='touch'?26:18));}drag=null;};
 canvas.onpointercancel=()=>{drag=null;};
 canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1:-1);};
 canvas.onkeydown=e=>{const v=chartMap.view;if(!v)return;const step=Math.min(v.width,v.height)/5,k={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
  if(k){e.preventDefault();pan(...k);}else if(e.key==='+'||e.key==='='){e.preventDefault();zoom(1);}else if(e.key==='-'||e.key==='_'){e.preventDefault();zoom(-1);}};
 $('chart-replay').hidden=!chartReplay;if(chartReplay)$('chart-replay-text').textContent=chartReplay.title;
 $('chart-replay-hide').onclick=()=>{chartReplay=null;$('chart-replay').hidden=true;Object.assign(chartFraming,{framing:'route'});drawChart();$('chart-canvas').focus({preventScroll:true});};
 requestAnimationFrame(drawChart);
}
// Re-list the fields after a choice, keeping focus on the chosen one.
function rerenderChartList(id){const list=dialog.querySelector('.chart-airports');if(!list)return;list.innerHTML=AIRPORTS.map(chartAirport).join('');list.querySelectorAll('[data-airport]').forEach(b=>b.onclick=()=>{if(selection.select(b.dataset.airport))rerenderChartList(b.dataset.airport);});radioKeys('.chart-airports [data-airport]');list.querySelector(`[data-airport="${id}"]`)?.focus({preventScroll:true});drawChart();}
// A labelled range with its value beside the label; values are kept in the bounds settings.js validates.
const sliderMarkup=(id,label,value,{min,max,step})=>`<div class="settings-slider"><label for="${id}"><span>${label}</span><output id="${id}-value" for="${id}">${percent(value)}</output></label><input type="range" id="${id}" min="${Math.round(min*100)}" max="${Math.round(max*100)}" step="${Math.round(step*100)}" value="${Math.round(value*100)}" aria-valuetext="${percent(value)}"/></div>`;
function bindSlider(id,apply){$(id).oninput=e=>{const v=Number(e.target.value)/100;apply(v);$(`${id}-value`).textContent=percent(v);e.target.setAttribute('aria-valuetext',percent(v));saveSettings();};}
// Resets customization only: the aircraft, airfield, logbook and the flight or mission underway carry on where they are.
function restoreDefaults(){
 const d=resetSettings(settings);for(const key of CUSTOMIZATION_KEYS)settings[key]=d[key];
 setQuality(settings.quality);controls.setResponse(settings.response);clearControls();setView(settings.camera,false);applyDisplay();applyUnits();drawMap();audio.setVolume(settings.volume);
 if(settings.muted&&audio.enabled)audio.toggle();updateSoundButton();saveSettings();
 showDialog('settings');$('restore-defaults').focus();toast('Settings restored to defaults');
}
function showDialog(type){
 if(!dialog.open)dialogReturnFocus=document.activeElement;
 if(type==='appearance'&&dialogType==='explore')exploreReturn={top:dialog.scrollTop,roster:dialog.querySelector('.aircraft-options').scrollTop};
 if(dialogType==='appearance')paintEditor.unmount();
 dialogType=type;
 clearControls();closeHeadingSelect();altitudeControls?.close();
 const heli=!!flight.type.flight.rotorcraft;
 let content='';
 if(type==='menu'){content=dialogHead('Flight deck')+`<div class="dialog-body"><button class="menu-link" data-next-dialog="explore">Explore the Alps <i data-lucide="arrow-up-right"></i></button><button class="menu-link" data-next-dialog="school">Flight school <i data-lucide="arrow-up-right"></i></button><button class="menu-link" data-next-dialog="missions">Missions <i data-lucide="arrow-up-right"></i></button><button class="menu-link" data-next-dialog="career">Career <i data-lucide="arrow-up-right"></i></button><button class="menu-link" data-next-dialog="daily">Today's challenge <i data-lucide="arrow-up-right"></i></button><button class="menu-link" data-next-dialog="chart">Navigation chart <i data-lucide="arrow-up-right"></i></button><button class="menu-link" data-next-dialog="logbook">Flight log <i data-lucide="arrow-up-right"></i></button><button class="menu-link" data-next-dialog="controls">Flight controls <i data-lucide="arrow-up-right"></i></button><button class="menu-link" data-next-dialog="environment">Weather <i data-lucide="arrow-up-right"></i></button></div>`;}else if(type==='environment'){
 content=dialogHead('A change of atmosphere')+`<div class="dialog-body"><p>Find your favorite light. Weather presets change the atmosphere, sunlight, visibility, and water.</p><div class="weather-options">${Object.entries(weatherData).map(([id,w])=>`<button class="weather-option ${settings.weather===id?'selected':''}" data-weather="${id}"><i data-lucide="${w.icon}"></i><div><strong>${w.label}</strong><span>${id==='clear'?'Blue skies. Endless visibility.':id==='golden'?'Warm light across the mountains.':'A moody sky above the valley.'}</span></div><span></span></button>`).join('')}</div><h3 class="dialog-section-title">Time of day</h3><div class="settings-sliders single"><div class="settings-slider"><label for="time-of-day"><span>Sunrise 06:50 · sunset 18:10</span><output id="time-of-day-value" for="time-of-day">${clockText((settings.time??PRESET_HOURS[settings.weather]))}</output></label><input type="range" id="time-of-day" min="0" max="2400" step="25" value="${Math.round((settings.time??PRESET_HOURS[settings.weather])*100)}" aria-label="Time of day"/></div></div><div class="segmented time-chips" role="group" aria-label="Times of day">${TIME_CHIPS.map(([label,h])=>`<button data-time="${h}">${label}</button>`).join('')}</div><h3 class="dialog-section-title">Wind</h3><div class="settings-row wind-row"><div><strong>${settings.wind==='calm'?'Calm air':`${windChoices[settings.wind].label} · ${windText(WIND_PRESETS[settings.wind])}`}</strong><p id="wind-now">${practice.owning||recovery.owning?`${practice.owning?'Crosswind practice':'Stall recovery'} holds ${windText(flight.windSnapshot().config)} for its attempt; this choice returns when it ends.`:`${windChoices[settings.wind].description} ${flight.windSnapshot().transitioning?'Blends in over a few flight seconds.':`${sampleText(flight.sampleWind())}.`}`}</p></div><div class="segmented" role="radiogroup" aria-label="Wind">${Object.entries(windChoices).map(([id,w])=>`<button role="radio" data-wind="${id}" aria-checked="${settings.wind===id}" tabindex="${settings.wind===id?0:-1}">${w.label}</button>`).join('')}</div></div><p class="dialog-note">Simulated weather presets. This is a procedural alpine world. Wind is chosen apart from the light: it moves the aircraft over the ground and the windsocks show it, while airspeed stays airspeed.</p></div>`;
 }else if(type==='settings'){
 const responseLabels=heli?['Cyclic fore / aft','Cyclic left / right','Yaw pedals','Collective']:['Pitch','Roll','Rudder','Throttle'];
 content=dialogHead('Make it your flight')+`<div class="dialog-body settings-body"><h3 class="dialog-section-title">Flight</h3><div class="settings-row"><div><strong>Graphics quality</strong><p>Balance detail with a smooth flight.</p></div><select id="graphics-quality" aria-label="Graphics quality"><option value="high" ${settings.quality==='high'?'selected':''}>High</option><option value="medium" ${settings.quality==='medium'?'selected':''}>Balanced</option><option value="low" ${settings.quality==='low'?'selected':''}>Performance</option></select></div>${toggleMarkup('setting-assist','Flight assist',heli?'Brakes to a hover; holds position, altitude and heading.':'Holds your heading and altitude.',flight.state.autopilot)}<div class="settings-row"><div><strong>Units</strong><p>Speed, height and climb everywhere you fly: instruments, groundspeed, altitude reminder, cards and flight log. Distances stay in nautical miles; mission briefs keep knots and feet.</p></div><div class="segmented" role="radiogroup" aria-label="Units">${[['aviation','kt · ft'],['metric','km/h · m']].map(([id,label])=>`<button role="radio" data-units="${id}" aria-checked="${settings.units===id}" tabindex="${settings.units===id?0:-1}">${label}</button>`).join('')}</div></div>${toggleMarkup('setting-invert','Invert pitch','Swap the up and down flight controls.',settings.invertPitch)}${toggleMarkup('setting-mouse','Mouse steering','Drag across the world to pitch and bank.',settings.mouseSteering)}${toggleMarkup('setting-shake','Cockpit vibration','Engine, runway, stall buffet and gusts move the view a little in cockpit view.',settings.cockpitShake!==false)}${toggleMarkup('setting-hands','Pilot\'s hands','Show your hands on the yoke, stick and throttle in cockpit view.',settings.pilotHands!==false)}`
 +`<h3 class="dialog-section-title">Control response</h3><p class="settings-help">How quickly keys, mouse and touch reach full deflection. Holding always gives full travel; 100% is the gentle default.</p><div class="settings-sliders">${['pitch','roll','yaw','throttle'].map((axis,i)=>sliderMarkup(`response-${axis}`,responseLabels[i],settings.response[axis],RESPONSE)).join('')}</div>`
 +`<h3 class="dialog-section-title">Camera</h3><div class="settings-row"><div><strong>View</strong><p>Saved for your next flight; C cycles it.</p></div><div class="segmented" role="radiogroup" aria-label="Camera view">${[['chase','Chase'],['cockpit','Cockpit'],['orbit','Orbit']].map(([id,label])=>`<button role="radio" data-view="${id}" aria-checked="${view===id}" tabindex="${view===id?0:-1}">${label}</button>`).join('')}</div></div><div class="settings-sliders single">${sliderMarkup('chase-distance','Chase distance',settings.chaseDistance,CHASE_DISTANCE)}</div>`
 +`<h3 class="dialog-section-title">Sound</h3>${toggleMarkup('setting-sound','Flight sound','Engines, wind and warning horns.',!settings.muted)}<div class="settings-sliders single">${sliderMarkup('master-volume','Master volume',settings.volume,VOLUME)}</div>`
 +`<h3 class="dialog-section-title">Display</h3>${toggleMarkup('setting-hud','Flight panels','Mission, weather and camera panels. Warnings stay visible; H shows everything.',settings.showHud)}${toggleMarkup('setting-glass','Glass HUD','Speed and altitude tapes around the view and a compact systems bar. Off brings back the classic instrument strip and top bar.',settings.glassHud)}${toggleMarkup('setting-instruments','Instrument strip','Airspeed, altitude, attitude, throttle and pause.',settings.showInstruments)}${toggleMarkup('setting-hints','Key hints','Keyboard reminders and frame rate.',settings.showHints)}${toggleMarkup('setting-crosshair','Crosshair','The centre marker ahead of the aircraft.',settings.showCrosshair)}${toggleMarkup('setting-performance','Realistic performance','Every aircraft climbs like its real-world class: about 730 ft/min in the trainer, 3,000 in the 737. Off brings back the classic, livelier climbs.',settings.realisticPerformance)}${toggleMarkup('setting-flight-path','Flight path marker','Where the aircraft is actually travelling, not where the nose points. Off by default; hidden with the flight panels.',settings.showFlightPath)}${toggleMarkup('setting-map','Navigation map','Show your position above the valley.',settings.showMap)}`
 +`<div class="settings-actions"><button class="secondary-btn" id="restore-defaults"><i data-lucide="rotate-ccw"></i>Restore defaults</button><button class="primary-btn" data-close>Back to the skies <i data-lucide="arrow-up-right"></i></button></div><p class="dialog-note">Restoring defaults keeps your aircraft, airfield, flight log and the flight in progress.</p></div>`;
 }else if(type==='controls'){
 const controls=[[heli?'Cyclic forward / backward':'Pitch down / up',['W','S']],[heli?'Cyclic left / right':'Bank left / right',['A','D']],['Alternate flight controls',['←','↑','↓','→']],[heli?'Yaw left / right':'Rudder left / right',['Q','E']],[heli?'Raise / lower collective':'Increase / decrease throttle',['Shift','Ctrl']],...(heli?[]:[['Wheel brakes · hold on the ground',['B']]]),...(hasPitchTrim(flight.type)?[['Trim nose down / up · hold to adjust',['[',']']],['Neutral trim',['T']]]:[]),['Change camera',['C']],...(heli?[]:[['Autopilot on / off',['Z']],['Primary flight display',['I']]]),['Pause / resume',['P']],[heli?'Hover hold':'Flight assist',['Space']],...(!heli&&!flight.type.fixedGear?[['Landing gear',['G']]]:[]),...(!heli&&!flight.type.noFlaps?[['Cycle flaps',['F']]]:[]),['Navigation map',['M']],['Map zoom out / in',['−','+']],['Map framing',['V']],['Navigation chart',['N']],['Approach plates',['J']],['NAV1 radio · next station in range',['K']],['Hide instruments',['H']],['Restart flight',['R']]];
 content=dialogHead('You have control')+`<div class="dialog-body"><p>${heli?`${hoverPercent(flight.type)}% collective hovers. Tilt forward with W to move; center the cyclic to level. Space brakes into a steady hover.`:'A little input goes a long way. Bank gently into turns and add power to climb. On the ground, Q / E steer the nosewheel once you are rolling: add a little power to taxi; at takeoff speed the same keys only nudge the nose.'}</p><div class="controls-list">${controls.map(([label,k])=>`<div class="control-row"><span>${label}</span><span>${k.map(v=>`<kbd>${v}</kbd>`).join('')}</span></div>`).join('')}</div><p class="dialog-note">On a phone, drag the left ${heli?'cyclic':'yoke'} to steer and hold + / − to adjust ${heli?'collective; use the two yaw buttons to turn':`throttle, and hold Brake to slow on the ground${hasPitchTrim(flight.type)?'. Hold the trim arrows to set a hands-off climb or descent; tap the value between them for neutral':''}`}. In orbit view, drag to look around and scroll to zoom. ${flight.type.name}: ${flight.type.help}</p><p class="dialog-note">Altitude reminder: open Set beside Altitude. Set feet MSL or Use current; selection arms a reminder, never flight assist. Acknowledge quiets the alert; Disarm stops monitoring. Helicopters use the same MSL reminder, separate from hover hold.</p>${heli?'':'<p class="dialog-note">Heading select: open Sel on the heading instrument, type or step a heading (arrow keys ±1°, Page Up / Down ±10°), then Hold heading. Choosing a value alone never steers; with assist on, a new value turns to it at the held altitude. Assist holds the nose heading, so wind can drift the track. Any stick or rudder input hands control back.</p>'}<p class="dialog-note">Navigation: Track is the direction of travel over the ground; Groundspeed includes wind drift. Compare them with nose heading and airspeed on the instruments. The chart estimates time to the field at present closing speed and shows Not closing for little, sideways or outbound progress.</p>${heli?'':'<p class="dialog-note">Glide-path lights beside the selected runway: two white and two red is on the landing path, more white is high, more red is low.</p>'}<button class="secondary-btn" id="coach-replay" data-close><i data-lucide="rotate-ccw"></i>Show first-flight tips again</button>${settings.glassHud?'<button class="secondary-btn" id="tour-replay" data-close><i data-lucide="scan"></i>Tour the flight deck again</button>':''}</div>`;
 }else if(type==='landing'){
 const f=selection.field,p=landingProfile(flight.type),h=p.helicopter,fit=missionAvailability(selection.airport,flight.type.id),hdg=headingDegrees(f.heading),name=flight.type.name;
 const caution=[fit.rating==='suitable'?`Tight fit for the ${name}: little runway to spare after the touchdown zone.`:'',f.caution].filter(Boolean).join(' ');
 content=dialogHead(`Land at ${f.name}`)+`<div class="dialog-body landing-brief"><span class="landing-eyebrow">Landing mission · runway ${f.runway} · heading ${hdg}° · ${f.elevation.toLocaleString('en')} m</span><h3>${name}</h3>${runwayWindMarkup(runwayAdvice())}`+(fit.available?`<p>${h?`Begin in a hover 46 ft above the marked ${p.contact==='wheels'?'landing':'skid'} box. Ease down with collective; keep the cyclic centred and use Q / E to face ${hdg}°.`:`Begin on a short final for runway ${f.runway}, heading ${hdg}°, with ${flight.type.fixedGear?'fixed gear': 'gear down'} and ${flight.type.noFlaps?'no flaps':'full flaps'}. Follow the three chartreuse approach cues to the outlined touchdown zone.`}</p>${h?'':'<p>Four glide-path lights beside the touchdown zone show the same path: two white and two red is on path, more white is high, more red is low. A simplified training aid, not a certified PAPI.</p>'}${caution?`<p class="mission-caution"><i data-lucide="triangle-alert"></i><span>${caution}</span></p>`:''}<ol><li>${h?`Land inside the small chartreuse box, level and below ${Math.round(p.maxSpeed*1.94384)} kt.`:`Hold ${Math.round(p.speed*1.94384)} kt on approach. W / S adjusts pitch; Shift / Ctrl adjusts power.`}</li><li>${h?`Start at ${Math.round(p.throttle*100)}% collective in a hover. Lower toward ${Math.round(p.throttle*100)-3}% with short taps to descend.`:'Near 25 ft above the runway, gently raise the nose with S to soften the descent. Reduce power with Ctrl.'}</li><li>Touch down below ${Math.round(p.maxSink*196.85)} ft/min, aligned within 12°. ${h?`Keep collective below ${Math.round(p.settlePower*100)}% and settle for 2 seconds.`:'Keep straight with Q / E, set power below 20% and hold B (or Brake) to slow below 6 kt for 2 seconds.'}</li></ol><p class="dialog-note">Manual control from the start. Assist remains available. ${h?(p.contact==='wheels'?'Wheeled landing gear is fixed; nothing to lower and no flaps.':'Skids are fixed; no gear or flaps required.'):'Use the first chartreuse zone; leaving the runway or overrunning ends the attempt.'} R retries this mission. Weather presets are visual only; the wind above moves the aircraft as it flies. Aircraft and runway performance use the existing arcade model.</p><button class="primary-btn" id="start-landing">${h?'Start precision landing':'Start final approach'} <i data-lucide="arrow-up-right"></i></button>`
 :`<p class="mission-caution unavailable" role="note"><i data-lucide="triangle-alert"></i><span>No scored landing here: the ${name} ${fit.reason.toLowerCase()}, and ${f.name} has ${f.runwayLength.toLocaleString('en')} × ${f.runwayWidth} m ${surfaceName(f)}.</span></p><p>Fly this mission at a field that suits it, or choose a lighter aircraft in Explore. You can still depart from ${f.name} in free flight.</p>${fit.alternatives.map(id=>{const a=AIRPORTS.find(x=>x.id===id);return`<button class="secondary-btn" data-mission-airport="${id}">Land at ${a.name} instead <i data-lucide="arrow-up-right"></i></button>`;}).join('')}<button class="primary-btn" data-next-dialog="explore">Choose another aircraft or field <i data-lucide="arrow-up-right"></i></button>`)+`</div>`;
 }else if(type==='course'){
 const c=course.course,fit=courseAvailability(flight.type),name=flight.type.name,rec=aircraftType(RECOMMENDED_AIRCRAFT),cruise=Math.round(flight.type.flight.cruiseSpeed*1.94384);
 const recommend=flight.type.id===RECOMMENDED_AIRCRAFT?`<p>The ${rec.name} is the recommended aircraft: forgiving, and slow enough to line up each gate.</p>`:`<p class="mission-caution"><i data-lucide="plane"></i><span>Recommended for a first run: the ${rec.name}, forgiving at about 100 kt. You fly the ${name} unless you switch.</span></p><button class="secondary-btn" data-course-aircraft="${rec.id}">Switch to the ${rec.name} <i data-lucide="plane"></i></button>`;
 const fast=fit.available&&cruise>210?`<p class="mission-caution"><i data-lucide="triangle-alert"></i><span>The ${name} cruises at ${cruise} kt. Ease power to below 210 kt (Ctrl) to make the turns between gates.</span></p>`:'';
 content=dialogHead(c.name)+`<div class="dialog-body landing-brief"><span class="landing-eyebrow">Checkpoint course · ${c.gates.length} gates · ${(c.length/1000).toFixed(1)} km · ${region(c.region).name}</span><h3>${name}</h3>`+(fit.available?`<p>Begin in the air at the south end of Lake Azure, lined up with gate 1, with flight assist holding you level. Fly the ${c.gates.length} gates north up the lake, past Alpine Field. The next gate is chartreuse; later ones are ivory.</p>${recommend}${fast}<ol><li>Fly through each gate's opening from the front. Around, over, under or backwards does not count.</li><li>Gates count only in order. The card names the next gate, its distance and which way to turn.</li><li>The clock runs on flight time: pausing or opening a dialog stops it. A crash ends the run; R or Retry starts again from the beginning.</li></ol><p class="dialog-note">Your best time is kept for this session only. Starting a landing mission ends the course; landing missions keep their own starts and scoring. Changing aircraft cancels the run.</p><button class="primary-btn" id="start-course">Start the course <i data-lucide="arrow-up-right"></i></button>`
 :`<p class="mission-caution unavailable" role="note"><i data-lucide="triangle-alert"></i><span>No course run in the ${name}: ${fit.reason.toLowerCase()}.</span></p><p>Choose a fixed-wing aircraft to fly the gates. Your helicopter stays selected until you change it.</p><button class="secondary-btn" data-course-aircraft="${rec.id}">Switch to the ${rec.name} <i data-lucide="plane"></i></button><button class="primary-btn" data-next-dialog="explore">Choose another aircraft <i data-lucide="arrow-up-right"></i></button>`)+`</div>`;
 }else if(type==='crosswind'){
 const fit=practiceAvailability(flight.type),b=practiceBrief(flight.type),f=b.field,name=flight.type.name,rec=aircraftType(PRACTICE.recommended);
 const into=b.side==='right'?'E':'Q',back=b.side==='right'?'Q':'E',bank=b.side==='right'?'D':'A',away=b.side==='right'?'left':'right';
 const recommend=flight.type.id===PRACTICE.recommended?`<p>The ${rec.name} is the recommended aircraft: slow, so the crab is easy to see and there is time to set it.</p>`:`<p class="mission-caution"><i data-lucide="plane"></i><span>Recommended for a first try: the ${rec.name}, slow enough to see the crab and set it. You fly the ${name} unless you switch.</span></p><button class="secondary-btn" data-crosswind-aircraft="${rec.id}">Switch to the ${rec.name} <i data-lucide="plane"></i></button>`;
 content=dialogHead(PRACTICE.name)+`<div class="dialog-body landing-brief"><span class="landing-eyebrow">Crosswind practice · ${f.name} · runway ${f.runway} · heading ${headingDegrees(f.heading)}°</span><h3>${name}</h3>`+(fit.available?`<p>The landing mission's approach to runway ${f.runway}, in a fixed wind set for the attempt. Begin lined up on a 3° final 1.1 km out with ${flight.type.fixedGear?'fixed gear':'gear down'}${flight.type.noFlaps?'':' and full flaps'}; touchdown and rollout are scored exactly as in the landing mission. Your own wind choice and destination return when the practice ends.</p><dl class="landing-metrics crosswind-brief"><div><dt>Wind</dt><dd>${b.report.replace(' kt','')} <small>kt</small></dd></div><div><dt>Crosswind</dt><dd>${knots(b.crosswind)} <small>kt from the ${b.side}, gusts ${knots(b.gustCrosswind)}</small></dd></div><div><dt>Headwind</dt><dd>${knots(b.headwind)} <small>kt</small></dd></div><div><dt>Crab at ${knots(b.speed)} kt</dt><dd>${wholeDegrees(b.crab)}<small>° ${b.side}</small></dd></div></dl>${recommend}<ol><li>Crab into the wind. Left alone, the wind carries you ${away} of the centreline. Turn about ${wholeDegrees(b.crab)}° ${b.side} with ${into}, or a gentle bank with ${bank} or the touch yoke, until the runway stops sliding sideways: the nose points ${b.side} of the runway while you track straight down it. The card shows which way you drift; the flight-path marker (Settings) shows where you are really going.</li><li>Flare, then straighten. Flare as in the landing mission with the crab still in; about 10 ft up, press ${back} to yaw the nose in line with the runway and hold the flare. In this simplified model the drift stops when the wheels touch, so straighten late and quickly. Touch down with wings level, within 12° of the runway: on a phone, without rudder, level the wings and flare with the crab still in.</li><li>Roll out as in the landing mission: idle power, hold B or Brake, and steer straight with Q / E or the yoke. Pausing or a dialog freezes the wind and the clock; R or Retry flies the same approach in the same gusts.</li></ol><p class="dialog-note">Simplified arcade wind, not real aircraft limits. Starting a landing mission or the checkpoint course, changing aircraft, or Free flight ends the practice.</p><button class="primary-btn" id="start-crosswind">Start crosswind practice <i data-lucide="arrow-up-right"></i></button>`
 :`<p class="mission-caution unavailable" role="note"><i data-lucide="triangle-alert"></i><span>No crosswind practice in the ${name}: ${fit.reason.charAt(0).toLowerCase()+fit.reason.slice(1)}.</span></p><p>Choose a fixed-wing aircraft that suits ${f.name}. The ${name} stays selected until you change it.</p><button class="secondary-btn" data-crosswind-aircraft="${rec.id}">Switch to the ${rec.name} <i data-lucide="plane"></i></button><button class="primary-btn" data-next-dialog="explore">Choose another aircraft <i data-lucide="arrow-up-right"></i></button>`)+`</div>`;
 }else if(type==='recovery'){
 const fit=recoveryAvailability(flight.type),name=flight.type.name,rec=aircraftType(RECOVERY.aircraft);
 content=dialogHead('Recover from a stall')+`<div class="dialog-body landing-brief"><span class="landing-eyebrow">Stall recovery · Mira T2 · calm air · manual flight</span><h3>${name}</h3>`+(fit.available?`<p>A repeatable exercise for the ${rec.name}. Start wings level at 82 kt, about 5,900 ft above sea level over the lake, with fixed gear, flaps retracted and neutral trim. Your wind returns when you leave; your destination stays selected.</p><ol><li>Slow down. Hold Ctrl (− on a phone) to idle power; keep wings level and the nose near the horizon. Wait for the STALL warning, usually near 49 kt in this clean setup. Flying slowly alone does not count.</li><li>Recover. Gently lower the nose below the horizon with W / ↑ (push the yoke forward), and add power with Shift / + to at least 80%. Let airspeed build to 68 kt before easing back toward the horizon with S / ↓ or the yoke.</li><li>Stabilize for 3 continuous seconds: 68–107 kt, nose within 3° of the horizon, wings within 5° of level and vertical speed within ±400 ft/min. Keep power at 80% or more; ease toward 80% if too fast. The card shows your nose attitude and stable time.</li></ol><p class="dialog-note">Manual control throughout; engaging assist ends this attempt. Keep flaps retracted. A crash, ground contact, less than 150 m terrain clearance, 250 m (820 ft) of height loss from the start, no stall within 60 seconds or no stable recovery within 45 seconds after the stall ends it. R / Retry repeats the setup; Free flight restores your wind. Pause, dialogs and a hidden tab stop the flight clock.</p><p class="dialog-note">Measures time from the first recorded stall to stable flight, and maximum height lost below the stall altitude. Simplified arcade practice, not certified flight training or proof of real-world technique.</p><button class="primary-btn" id="start-recovery">Start Mira T2 stall recovery <i data-lucide="arrow-up-right"></i></button>`:`<p class="mission-caution unavailable" role="note"><i data-lucide="triangle-alert"></i><span>No scored stall recovery in the ${name}. ${fit.reason}.</span></p><p>Your ${name} stays selected until you switch. This exercise uses the ${rec.name}’s clean configuration, controls and measured targets.</p><button class="secondary-btn" id="recovery-aircraft">Switch to the ${rec.name} <i data-lucide="plane"></i></button><button class="primary-btn" data-next-dialog="explore">Back to Explore <i data-lucide="arrow-up-right"></i></button>`)+`</div>`;
 }else if(type==='missions'){
 content=dialogHead('Missions')+missionsScreenMarkup({missions:MISSIONS,progress:missionProgress,typeId:flight.type.id,career:{name:career.name,line:careerLine(career,missionProgress)},jobs:jobsBoardMarkup(career,missionProgress)+charterBoardMarkup(charterJobs,charterState,{typeId:flight.type.id,owned:career.owned}),payOf:m=>cardPayText(career,m),daily:schoolCardMarkup(missionProgress)+dailyCardMarkup(dailyView(dailyRecords,daily.key),{typeId:flight.type.id,compact:true})});
 }else if(type==='daily'){
 content=dialogHead("Today's challenge")+dailyCardMarkup(dailyView(dailyRecords,daily.key),{typeId:flight.type.id});
 }else if(type==='school'){
 content=dialogHead('Flight school')+schoolScreenMarkup(missionProgress,{typeId:flight.type.id});
 }else if(type==='career'){
 content=dialogHead('Career')+careerScreenMarkup(career,missionProgress,{formatDate:formatFlightDate,typeId:flight.type.id});
 }else if(type==='mission'){
 const mm=missionById(briefMission)??MISSIONS[0];
 content=dialogHead(mm.name)+missionBriefMarkup({mission:mm,type:flight.type,progress:missionProgress,availability:catalogAvailability(mm,flight.type),extra:briefPayMarkup(career,mm,flight.type.id)+`<p class="mission-ghost-brief"><i data-lucide="ghost"></i><span>${ghostBriefLine(ghosts[mm.id]??null)}</span></p>`+payloadBriefMarkup(payloadFor(mm))+raceFieldBriefMarkup(raceField(mm))});
 }else if(type==='appearance'){
 content=paintEditor.markup();
 }else if(type==='explore'){
 const sel=selection.airport;
 content=dialogHead('A world above it all')+`<div class="dialog-body"><div class="explore-hero"><svg viewBox="0 0 420 140" aria-label="Alpine mountains"><rect width="420" height="140" fill="hsl(197 30% 66%)"/><path d="M0 98 65 25 92 56 155 9 212 88 270 17 352 102 390 48 420 85v55H0" fill="hsl(205 17% 44%)"/><path d="m65 25-27 30 18-5 11 9 8-18 17 15Zm90-16-39 48 29-14 17 9 14-13 36 49Zm115 8-26 32 17-4 12 13 12-10 25 15Z" fill="hsl(195 20% 91%)"/><path d="M0 109 91 69 177 123 271 72 420 112v28H0" fill="hsl(162 18% 29%)"/><path d="M0 140 168 113 252 117 342 140" fill="hsl(182 42% 42%)"/></svg></div><div class="explore-name"><h3>The Swiss Alps</h3><span>FREE FLIGHT</span></div><p class="explore-description">A winding turquoise lake. Snow-covered ridgelines. Quiet villages tucked into the mountains. Explore our original world inspired by Switzerland's Bernese Oberland.</p><div class="aircraft-appearance-entry"><div><span>Selected aircraft</span><strong>${flight.type.name}</strong></div><button id="customize-aircraft">Customize appearance <i data-lucide="arrow-up-right"></i></button></div><h3 class="dialog-section-title fleet-heading">Aircraft <span id="roster-count">${Object.keys(FLEET).length} to fly · scroll to explore</span></h3>${filterChips('roster',rosterFilters(Object.values(FLEET)))}<div class="weather-options aircraft-options" role="radiogroup" aria-label="Aircraft">${Object.values(FLEET).map(t=>`<button class="weather-option ${t.id===flight.type.id?'selected':''}" ${matchesFilter(t,exploreFilters.roster)?'':'hidden '}role="radio" tabindex="${t.id===flight.type.id?0:-1}" aria-checked="${t.id===flight.type.id}" data-aircraft="${t.id}"><i data-lucide="plane"></i><div><strong>${t.name} <small>${t.badge}</small></strong><span>${t.choice}</span>${landingRecords[t.id]?(g=>`<span class="roster-best ${g.tone}">Best landing ${withUnit('climb',landingRecords[t.id].sink,settings.units)} · ${g.label}</span>`)(landingGrade(landingRecords[t.id].sink/t.flight.maxTouchdownSink)):''}</div><span></span></button>`).join('')}</div><p class="dialog-note">Changing aircraft saves this flight and starts the new one in the air.</p><h3 class="dialog-section-title fleet-heading" id="airport-heading">Airfield <span id="airfield-count">${AIRPORTS.length} fields · fit for the ${flight.type.name}</span></h3>${filterChips('airfield',airfieldFilters(AIRPORTS,flight.type.id))}<div class="weather-options airport-options" role="radiogroup" aria-labelledby="airport-heading">${AIRPORTS.map(airportOption).join('')}</div>${airportDetail()}<button class="primary-btn" id="explore-landing">Land at ${sel.name} · ${selection.runway} <i data-lucide="arrow-up-right"></i></button><button class="primary-btn" id="explore-start">Start in the air <i data-lucide="arrow-up-right"></i></button><button class="secondary-btn" id="explore-missions">Missions · ${MISSIONS.length} to fly <i data-lucide="flag"></i></button><button class="secondary-btn" id="explore-course">Checkpoint course · ${course.course.name} <i data-lucide="arrow-up-right"></i></button><button class="secondary-btn" id="explore-crosswind">${PRACTICE.name} · Alpine Field 36 <i data-lucide="arrow-up-right"></i></button><button class="secondary-btn" id="explore-recovery">Stall recovery · Mira T2 <i data-lucide="arrow-up-right"></i></button><button class="secondary-btn" id="runway-start">${heli?'Lift off from':'Depart'} ${sel.name} · runway ${selection.runway} <i data-lucide="plane"></i></button>${heli?'':`<button class="secondary-btn" id="stand-start">Taxi out from the stand · call Ground, then Tower <i data-lucide="radio"></i></button>`}<button class="secondary-btn" data-next-dialog="chart">See ${sel.name} on the navigation chart <i data-lucide="map"></i></button><p class="dialog-note">Original procedural scenery and aircraft. An accessible flight experience with an arcade flight model.</p></div>`;
 }else if(type==='chart'){
 content=dialogHead('Navigation chart')+`<div class="dialog-body chart-body"><div class="chart-map"><canvas id="chart-canvas" tabindex="0" role="img" aria-describedby="chart-help"></canvas><span class="map-north" aria-hidden="true">N <span>↑</span></span></div><div class="chart-side"><p class="chart-replay" id="chart-replay" hidden><span id="chart-replay-text"></span><button id="chart-replay-hide">Hide</button></p><div class="chart-readout" id="chart-readout" aria-live="polite"></div><div class="chart-tools"><div class="chart-framing" role="radiogroup" aria-label="Chart framing">${FRAMINGS.map(f=>`<button role="radio" data-framing="${f}">${FRAMING_LABELS[f]}</button>`).join('')}</div><div class="chart-zoom"><button id="chart-zoom-out" aria-label="Zoom chart out"><i data-lucide="minus"></i></button><button id="chart-zoom-in" aria-label="Zoom chart in"><i data-lucide="plus"></i></button></div></div><h3 class="dialog-section-title">Destination</h3><div class="chart-airports" role="radiogroup" aria-label="Destination airfield">${AIRPORTS.map(chartAirport).join('')}</div><h3 class="dialog-section-title">Approach plates</h3><div class="chart-plates">${ILS_APPROACHES.map(plateButton).join('')}</div><p class="dialog-note" id="chart-help">Choose the destination here or on the map; selection matches Explore. Track and groundspeed measure ground travel. The estimate projects present closing speed from the paused flight state; it does not predict landing time. Drag / arrows pan; + / − zoom.</p><button class="secondary-btn" data-next-dialog="explore">Departures and landing missions <i data-lucide="arrow-up-right"></i></button></div></div>`;
 }else if(type==='plate'){
 const ils=currentPlate();
 content=dialogHead(`${AIRPORTS.find(a=>a.id===ils.airport).name} · ILS ${ils.runway}`)+`<div class="dialog-body plate-body"><div class="plate-sheet"><canvas id="plate-canvas" role="img" aria-label="Approach plate: ${AIRPORTS.find(a=>a.id===ils.airport).name}, ILS runway ${ils.runway}, localizer ${ils.ident} ${ils.freq.toFixed(2)}"></canvas></div><div class="plate-side"><h3 class="dialog-section-title">Approach plates</h3><div class="chart-plates">${ILS_APPROACHES.map(plateButton).join('')}</div><p class="dialog-note">Each plate is worked out from the world itself: the 3° glide path and its fixes, the ground under them, the minimum sector altitude within 10 NM and the radio aids nearby. Fictional procedures for the simulator, not for real-world navigation.</p><button class="primary-btn" id="plate-fly">Fly this approach · NAV1 on ${ils.ident} <i data-lucide="arrow-up-right"></i></button><button class="secondary-btn" id="plate-fly-imc">Fly it in cloud, down to minimums <i data-lucide="cloud"></i></button><button class="secondary-btn" data-next-dialog="chart">Back to the navigation chart <i data-lucide="map"></i></button></div></div>`;
 }else if(type==='logbook'){
 const {time:totalTime,distance:totalDistance}=flightTotals(savedFlights,{time:flight.state.flightTime,distance:flight.state.distance});
 const s=flight.state,h=logHighlights(savedFlights),feet=m=>withUnit('altitude',m,settings.units),now=s.crashed||flightLandings?flightOutcome({outcome:s.crashed?'crashed':'ground',landings:flightLandings}):{label:'In progress',tone:'muted'};
 const sketchMarkup=(route,o,replay)=>{const k=routeSketch(route),svg=k?`<svg viewBox="0 0 56 36" aria-hidden="true"><path d="${k.d}"/><circle class="from" cx="${k.start[0]}" cy="${k.start[1]}" r="1.8"/><circle class="to ${o?.tone??'muted'}" cx="${k.end[0]}" cy="${k.end[1]}" r="2.4"/></svg>`:'';
  return k&&replay!==undefined?`<button class="log-route" data-replay="${replay}" aria-label="Show this flight on the navigation chart" title="Show on the navigation chart">${svg}</button>`:`<span class="log-route" aria-hidden="true">${svg}</span>`;};
 const logRow=(title,detail,time,o,route,replay)=>`<div class="log-row">${sketchMarkup(route,o,replay)}<div class="log-main"><strong>${title}</strong><span>${detail}</span></div><div class="log-end"><strong>${formatTime(time)}</strong>${o?`<span class="log-outcome ${o.tone}">${o.label}</span>`:''}</div></div>`;
 content=dialogHead('Every flight is a story')+`<div class="dialog-body"><p>Your time in the skies, saved on this browser.</p><div class="log-stats"><div class="log-stat"><span>Total flight time</span><strong>${formatTime(totalTime)}</strong></div><div class="log-stat"><span>Distance explored</span><strong>${(totalDistance/1852).toFixed(1)} <span>NM</span></strong></div></div>${h.flights?`<p class="log-highlights">${h.flights} saved flight${h.flights===1?'':'s'} · ${h.landings} landing${h.landings===1?'':'s'} · highest ${feet(h.highest)}${h.smoothest!==null?` · smoothest landing ${withUnit('climb',h.smoothest,settings.units)}`:''}</p>`:''}<h3 class="dialog-section-title">Missions</h3>${missionLogMarkup(missionProgress,{formatDate:formatFlightDate})}<h3 class="dialog-section-title">Current flight</h3>${logRow(flight.type.name,`${$('mission-title').textContent} · ${(s.distance/1852).toFixed(1)} NM · highest ${feet(Math.max(flightMaxAlt,s.position.y))}`,s.flightTime,now,sketchRoute(liveRoute()))}<h3 class="dialog-section-title">Previous flights</h3>${savedFlights.length?savedFlights.slice(0,8).map((f,i)=>logRow(f.aircraft?aircraftType(f.aircraft).name:'Earlier flight',`${formatFlightDate(f.date)} · ${(f.distance/1852).toFixed(1)} NM${f.maxAltitude?` · highest ${feet(f.maxAltitude)}`:''}${f.bestSink!==undefined?` · best landing ${withUnit('climb',f.bestSink,settings.units)}`:''}`,f.time,flightOutcome(f),f.route,i)).join(''):'<div class="empty-log">Your adventure is just beginning. Flights are saved when you restart or leave the simulator.</div>'}</div>`;
 }
 $('dialog-content').innerHTML=content;dialog.classList.toggle('chart-dialog',type==='chart'||type==='plate');dialog.classList.toggle('missions-dialog',type==='missions'||type==='career'||type==='school');dialog.classList.toggle('settings-dialog',type==='settings');dialog.classList.toggle('recovery-dialog',type==='recovery');dialog.classList.toggle('paint-dialog',type==='appearance');if(type==='appearance')dialog.setAttribute('aria-labelledby','paint-title');else dialog.removeAttribute('aria-labelledby');if(type!=='chart')chartMap=null;
 refreshIcons();if(!dialog.open)dialog.showModal();
 if(type==='recovery'){dialog.scrollTop=0;dialog.querySelector('[data-close]').focus({preventScroll:true});}
 dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>dialog.close());dialog.querySelectorAll('[data-next-dialog]').forEach(b=>b.onclick=()=>showDialog(b.dataset.nextDialog));
 dialog.querySelectorAll('[data-weather]').forEach(b=>b.onclick=()=>{setTime(null,false);setWeather(b.dataset.weather);showDialog('environment');});
 if($('time-of-day')){$('time-of-day').oninput=e=>setTime(Number(e.target.value)/100,false);dialog.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>{setTime(Number(b.dataset.time));showDialog('environment');});}
 if(type==='environment'){dialog.querySelectorAll('[data-wind]').forEach(b=>b.onclick=()=>{if(setWind(b.dataset.wind)){showDialog('environment');dialog.querySelector(`[data-wind="${b.dataset.wind}"]`)?.focus();}});radioKeys('[data-wind]');}
 if(type==='settings'){
 $('graphics-quality').onchange=e=>setQuality(e.target.value);
 $('setting-assist').onclick=e=>{flight.toggleAutopilot();e.currentTarget.setAttribute('aria-checked',flight.state.autopilot);updateAssist();};
 for(const [id,key] of [['setting-invert','invertPitch'],['setting-mouse','mouseSteering'],['setting-shake','cockpitShake'],['setting-hands','pilotHands']])$(id).onclick=e=>{settings[key]=!settings[key];clearControls();e.currentTarget.setAttribute('aria-checked',settings[key]);saveSettings();};
 $('setting-map').onclick=e=>{toggleMap();e.currentTarget.setAttribute('aria-checked',settings.showMap);};
 for(const [id,key] of [['setting-hud','showHud'],['setting-instruments','showInstruments'],['setting-hints','showHints'],['setting-crosshair','showCrosshair'],['setting-flight-path','showFlightPath'],['setting-glass','glassHud'],['setting-performance','realisticPerformance']])$(id).onclick=e=>{settings[key]=!settings[key];if(key==='realisticPerformance'){setPerformance(FLEET,settings.realisticPerformance);toast(settings.realisticPerformance?'Realistic performance · every aircraft climbs like its real-world class':'Classic performance · the livelier climbs');}applyDisplay();saveSettings();e.currentTarget.setAttribute('aria-checked',settings[key]);};
 for(const axis of ['pitch','roll','yaw','throttle'])bindSlider(`response-${axis}`,v=>{settings.response[axis]=v;controls.setResponse(settings.response);});
 bindSlider('chase-distance',v=>{settings.chaseDistance=v;sceneDirty=true;});
 bindSlider('master-volume',v=>{settings.volume=v;audio.setVolume(v);});
 dialog.querySelectorAll('[data-units]').forEach(b=>b.onclick=()=>{settings.units=b.dataset.units;saveSettings();applyUnits();updateUI(frameTime);dialog.querySelectorAll('[data-units]').forEach(o=>{const on=o.dataset.units===settings.units;o.setAttribute('aria-checked',on);o.tabIndex=on?0:-1;});});radioKeys('[data-units]');dialog.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{setView(b.dataset.view,false);dialog.querySelectorAll('[data-view]').forEach(o=>{const on=o.dataset.view===view;o.setAttribute('aria-checked',on);o.tabIndex=on?0:-1;});});radioKeys('[data-view]');
 $('setting-sound').onclick=async e=>{const b=e.currentTarget;await setSound(settings.muted);b.setAttribute('aria-checked',!settings.muted);};
 $('restore-defaults').onclick=restoreDefaults;
 }
 if(type==='appearance'){dialog.scrollTop=0;paintEditor.mount($('dialog-content'));}
 if(type==='controls')$('tour-replay')?.addEventListener('click',()=>{tourChecked=false;tourForced=true;});
 if(type==='controls')$('coach-replay').addEventListener('click',()=>{coach.restart();coachDoneUntil=0;coachShown='';toast('First-flight tips start once you are flying freely');});
 if(type==='logbook')dialog.querySelectorAll('[data-replay]').forEach(b=>b.onclick=()=>{const f=savedFlights[Number(b.dataset.replay)];if(f?.route)replayFlight(f);});
 if(type!=='chart')chartReplay=null;
 if(type==='chart')setupChart();
 if(type==='plate'){setupPlate();const ils=currentPlate(),fly=imc=>{const f=resolveAirport(ils.airport,ils.runway).field;selection.select(ils.airport,ils.runway);if(imc)imcApproach(f);else approachStart(f);
  // Then back out along the course to the plate's FAF, at its altitude: the whole final to fly on the needles.
  const faf=plateData(ils).faf,st=flight.state;st.position.set(faf.x,faf.altitude*.3048,faf.z);trailOrigin.copy(st.position);flightMaxAlt=st.position.y;initialCamera=true;sceneDirty=true;
  navRadio.tune(ils);dialog.close();toast(`${ils.ident} · FAF ${faf.distance.toFixed(1)} NM · ${Math.round(faf.altitude).toLocaleString('en')} ft · fly the needles`);};$('plate-fly').onclick=()=>fly(false);$('plate-fly-imc').onclick=()=>fly(true);}
 dialog.querySelectorAll('[data-plate]').forEach(b=>b.onclick=()=>{plateIdent=b.dataset.plate;showDialog('plate');});
 if(type==='landing'){if($('start-landing'))$('start-landing').onclick=()=>{if(startLanding(selection.field))dialog.close();};dialog.querySelectorAll('[data-mission-airport]').forEach(b=>b.onclick=()=>{selection.select(b.dataset.missionAirport);showDialog('landing');$('start-landing')?.focus();});}
 if(type==='missions'){dialog.querySelectorAll('[data-mission]').forEach(b=>b.onclick=()=>{briefMission=b.dataset.mission;showDialog('mission');dialog.scrollTop=0;});$('open-career').onclick=()=>showDialog('career');}
 if(type==='missions'||type==='daily'){$('start-daily').onclick=()=>{if(startDaily())dialog.close();};}
 if(type==='missions'){$('open-school').onclick=()=>showDialog('school');}
 if(type==='school'){dialog.querySelectorAll('[data-mission]').forEach(b=>b.onclick=()=>{briefMission=b.dataset.mission;showDialog('mission');dialog.scrollTop=0;});}
 if(type==='career'){dialog.querySelectorAll('[data-home]').forEach(b=>b.onclick=()=>{career=setHome(career,career.home===b.dataset.home?null:b.dataset.home);saveCareer(career);const top=dialog.scrollTop;showDialog('career');dialog.scrollTop=top;toast(career.home?`Home base: ${airportById(career.home).name}`:'No home base','',career.home?'Missions that start there pay 10% more':'');});
  dialog.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>{const r=buyAircraft(career,b.dataset.buy);if(!r.ok){toast(r.reason);return;}career=r.career;saveCareer(career);const top=dialog.scrollTop;showDialog('career');dialog.scrollTop=top;toast(`${aircraftType(b.dataset.buy).name} is in your hangar`,'',`${formatMoney(career.balance)} left`);});
  const nm=$('career-name');nm.onchange=()=>{career=renamePilot(career,nm.value);saveCareer(career);nm.value=career.name;};nm.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')nm.blur();};}
 if(type==='mission'){$('start-mission')&&($('start-mission').onclick=()=>{if(startMission(briefMission))dialog.close();});dialog.querySelectorAll('[data-mission-aircraft]').forEach(b=>b.onclick=()=>{setAircraft(b.dataset.missionAircraft);showDialog('mission');$('start-mission')?.focus();});}
 if(type==='course'){$('start-course')&&($('start-course').onclick=()=>{if(startCourse())dialog.close();});dialog.querySelectorAll('[data-course-aircraft]').forEach(b=>b.onclick=()=>{setAircraft(b.dataset.courseAircraft);showDialog('course');$('start-course')?.focus();});}
 if(type==='recovery'){if($('start-recovery'))$('start-recovery').onclick=()=>{if(startRecovery())dialog.close();};if($('recovery-aircraft'))$('recovery-aircraft').onclick=()=>{setAircraft(RECOVERY.aircraft);showDialog('recovery');};}
 if(type==='crosswind'){$('start-crosswind')&&($('start-crosswind').onclick=()=>{if(startCrosswind())dialog.close();});dialog.querySelectorAll('[data-crosswind-aircraft]').forEach(b=>b.onclick=()=>{setAircraft(b.dataset.crosswindAircraft);showDialog('crosswind');$('start-crosswind')?.focus();});}
 if(type==='explore'){
 $('customize-aircraft').onclick=()=>showDialog('appearance');
 $('explore-landing').onclick=()=>showDialog('landing');$('explore-missions').onclick=()=>showDialog('missions');$('explore-course').onclick=()=>showDialog('course');$('explore-crosswind').onclick=()=>showDialog('crosswind');$('explore-recovery').onclick=()=>showDialog('recovery');$('explore-start').onclick=()=>{cancelLanding(false);restart();dialog.close();};$('runway-start').onclick=()=>{runwayStart();dialog.close();};$('stand-start')&&($('stand-start').onclick=()=>{standStart();dialog.close();});
 for(const kind of ['roster','airfield']){dialog.querySelectorAll(`[data-${kind}-filter]`).forEach(b=>b.onclick=()=>{exploreFilters[kind]=b.dataset[`${kind}Filter`];applyChipFilter(kind,true);});applyChipFilter(kind,false);}radioKeys('[data-aircraft]');radioKeys('[data-airport]');radioKeys('[data-runway]');
 dialog.querySelectorAll('[data-aircraft]').forEach(b=>b.onclick=()=>{if(setAircraft(b.dataset.aircraft))rerenderExplore(`[data-aircraft="${b.dataset.aircraft}"]`);});
 // Choosing a field or runway only changes the selection; departures and missions start from the buttons.
 dialog.querySelectorAll('[data-airport]').forEach(b=>b.onclick=()=>{if(selection.select(b.dataset.airport))rerenderExplore(`[data-airport="${b.dataset.airport}"]`);});
 dialog.querySelectorAll('[data-runway]').forEach(b=>b.onclick=()=>{if(selection.select(selection.id,b.dataset.runway))rerenderExplore(`[data-runway="${b.dataset.runway}"]`);});
 }
 // The wind suggestion is applied only here, by the pilot: it selects the other runway and changes nothing else.
 dialog.querySelectorAll('[data-apply-runway]').forEach(b=>b.onclick=()=>{if(!applyAdvice(selection,runwayAdvice()))return;toast(`Runway ${selection.runway} selected · into wind`);
  if(type==='explore')rerenderExplore(`[data-runway="${selection.runway}"]`);else{showDialog(type);$('start-landing')?.focus();}});
}
document.querySelectorAll('[data-dialog]').forEach(b=>b.onclick=()=>showDialog(b.dataset.dialog));
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
function formatTime(t){const h=Math.floor(t/3600);return`${h?String(h).padStart(2,'0')+':':''}${String(Math.floor(t/60)%60).padStart(2,'0')}:${String(Math.floor(t)%60).padStart(2,'0')}`;}
const handledKeys=['KeyB','BracketLeft','BracketRight','KeyT','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','ControlLeft','ControlRight','KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','KeyP','KeyC','KeyG','KeyF','KeyM','KeyH','KeyO','KeyL','KeyR','KeyN','KeyJ','KeyK','KeyV','Minus','Equal','NumpadSubtract','NumpadAdd','KeyZ','KeyI','KeyY','Slash'];
window.addEventListener('keydown',e=>{
 if(hudTour.isOpen())return;
 if(shareSheet.open){if(e.key==='Escape'){e.preventDefault();shareSheet.hide();}return;}
 if(photoMode.active&&!dialog.open){if(photoMode.key(e))e.preventDefault();return;}
 if(replay.active&&!dialog.open){if(replay.key(e))e.preventDefault();return;}
 if(dialog.open||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
 if(worldMap.isOpen()||showroom.isOpen()||missionHub.isOpen()||welcome.isOpen()||whatsNew.isOpen())return;
 if(menuState.open){if(!e.repeat&&!e.target.closest?.('.main-menu button')&&mainMenu.key(e))e.preventDefault();else if(e.key==='Enter'&&e.target.closest?.('.main-menu button'))return;return;}
 if(handledKeys.includes(e.code))e.preventDefault();
 if(e.repeat)return;
 if(!paused&&!flight.state.crashed){keys.add(e.code);queueControls(e.timeStamp/1000);}
 ({KeyU:toggleThermals,Slash:()=>{const b=flight.toggleSpeedbrake();if(b!==null)toast(b?'Speedbrakes out':'Speedbrakes stowed','',b?'/ stows them':'/ extends them');},KeyY:()=>aerotow.release(flight.state),KeyP:()=>setPaused(!paused),Space:toggleAssist,KeyZ:()=>autopilotPanel.toggle(),KeyI:()=>flight.type.flight.rotorcraft?hfd.toggle():pfd.toggle(),KeyC:cycleView,KeyO:openPhotoMode,KeyL:openReplay,KeyG:gear,KeyF:flaps,KeyM:toggleMap,KeyH:()=>glassScreen()?cycleHudMode():toggleHud(),KeyR:()=>restart(),KeyT:resetTrim,KeyX:transmitRadio,KeyN:()=>showDialog('chart'),KeyJ:()=>showDialog('plate'),KeyK:()=>navRadio.cycle(),KeyV:cycleMapFraming,Minus:()=>zoomMap(-1),NumpadSubtract:()=>zoomMap(-1),Equal:()=>zoomMap(1),NumpadAdd:()=>zoomMap(1)})[e.code]?.();
});
window.addEventListener('keyup',e=>{if(dialog.open)return;const trimming=(e.code==='BracketLeft'||e.code==='BracketRight')&&keys.has(e.code);keys.delete(e.code);queueControls(e.timeStamp/1000);if(trimming&&hasPitchTrim(flight.type))toast(`Pitch trim ${trimText(flight.state.pitchTrim)}`);});window.addEventListener('blur',clearControls);
document.addEventListener('visibilitychange',()=>{clearControls();altitudeReminder.update(flight.state,{suspended:true,finished:activities.finished});});
let orbitDrag=null;
worldContainer.addEventListener('pointerdown',e=>{if(dialog.open||paused||flight.state.crashed)return;worldContainer.focus();if(view==='orbit'){orbitDrag={x:e.clientX,y:e.clientY};worldContainer.setPointerCapture(e.pointerId);}else if(view==='cockpit'&&!settings.mouseSteering){headDrag={x:e.clientX,y:e.clientY};worldContainer.setPointerCapture(e.pointerId);}else if(settings.mouseSteering){mouse.active=true;worldContainer.setPointerCapture(e.pointerId);}});
worldContainer.addEventListener('pointermove',e=>{if(headDrag){sceneDirty=true;head.yaw=THREE.MathUtils.clamp(head.yaw-(e.clientX-headDrag.x)*.0045/head.zoom,-2.4,2.4);head.pitch=THREE.MathUtils.clamp(head.pitch-(e.clientY-headDrag.y)*.0045/head.zoom,-1.1,0.7);headDrag={x:e.clientX,y:e.clientY};}else if(orbitDrag){sceneDirty=true;orbitAngle-=(e.clientX-orbitDrag.x)*.008;orbitHeight=THREE.MathUtils.clamp(orbitHeight+(e.clientY-orbitDrag.y)*.09,-8,35);orbitDrag={x:e.clientX,y:e.clientY};}else if(mouse.active){const r=worldContainer.getBoundingClientRect();mouse.roll=THREE.MathUtils.clamp((e.clientX-r.left-r.width/2)/(r.width*.3),-1,1);mouse.pitch=THREE.MathUtils.clamp((flight.type.flight.rotorcraft?1:-1)*(e.clientY-r.top-r.height/2)/(r.height*.3),-1,1);queueControls(e.timeStamp/1000);}});
const stopPointer=e=>{orbitDrag=null;headDrag=null;mouse.active=false;mouse.pitch=0;mouse.roll=0;queueControls(e.timeStamp/1000);};worldContainer.addEventListener('pointerup',stopPointer);worldContainer.addEventListener('pointercancel',stopPointer);worldContainer.addEventListener('lostpointercapture',stopPointer);
worldContainer.addEventListener('wheel',e=>{if(view==='orbit'){e.preventDefault();sceneDirty=true;orbitDistance=THREE.MathUtils.clamp(orbitDistance+e.deltaY*.025,18,85);}else if(view==='cockpit'){e.preventDefault();sceneDirty=true;head.zoom=THREE.MathUtils.clamp(head.zoom-e.deltaY*.0012,0.75,2.5);}},{passive:false});
worldContainer.addEventListener('dblclick',()=>{if(view==='cockpit')recentreHead();});
const yoke=$('touch-yoke'),knob=$('yoke-knob');let yokeId=null;
function yokeMove(e){const r=yoke.getBoundingClientRect(),dx=THREE.MathUtils.clamp((e.clientX-r.left-r.width/2)/39,-1,1),dy=THREE.MathUtils.clamp((e.clientY-r.top-r.height/2)/39,-1,1);touch.roll=dx;touch.pitch=flight.type.flight.rotorcraft?dy:-dy;knob.style.transform=`translate(${dx*29}px,${dy*29}px)`;queueControls(e.timeStamp/1000);}
yoke.addEventListener('pointerdown',e=>{e.preventDefault();if(yokeId!==null||paused||dialog.open||flight.state.crashed)return;yokeId=e.pointerId;yoke.setPointerCapture(e.pointerId);yokeMove(e);});yoke.addEventListener('pointermove',e=>{if(e.pointerId===yokeId)yokeMove(e);});
function resetYoke(e){yokeId=null;touch.pitch=0;touch.roll=0;knob.style.transform='';queueControls(e?e.timeStamp/1000:undefined);}for(const event of ['pointerup','pointercancel','lostpointercapture'])yoke.addEventListener(event,e=>{if(e.pointerId===yokeId)resetYoke(e);});
for(const [id,v]of [['throttle-up',1],['throttle-down',-1]]){
 const b=$(id),sync=e=>{touch.throttle=THREE.MathUtils.clamp([...throttlePointers.values()].reduce((a,b)=>a+b,0),-1,1);queueControls(e.timeStamp/1000);};
 b.onpointerdown=e=>{e.preventDefault();if(paused||dialog.open||flight.state.crashed)return;b.setPointerCapture(e.pointerId);throttlePointers.set(e.pointerId,v);sync(e);};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,e=>{throttlePointers.delete(e.pointerId);sync(e);});
}

// Separate pointers allow cyclic, collective and yaw to be used together on a phone.
for(const [id,v] of [['yaw-left',-1],['yaw-right',1]]){
 const b=$(id),sync=e=>{touch.yaw=THREE.MathUtils.clamp([...yawPointers.values()].reduce((a,b)=>a+b,0),-1,1);queueControls(e.timeStamp/1000);};
 b.onpointerdown=e=>{e.preventDefault();if(paused||dialog.open||flight.state.crashed)return;b.setPointerCapture(e.pointerId);yawPointers.set(e.pointerId,v);sync(e);};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,e=>{yawPointers.delete(e.pointerId);sync(e);});
}

// Hold-to-brake: any finger on the button holds the wheel brakes; lifting, cancelling or losing it releases them.
{
 const b=$('touch-brake'),sync=e=>{touch.brake=brakePointers.size?1:0;b.classList.toggle('active',!!touch.brake);b.setAttribute('aria-pressed',!!touch.brake);queueControls(e.timeStamp/1000);};
 b.onpointerdown=e=>{e.preventDefault();if(paused||dialog.open||flight.state.crashed||flight.type.flight.rotorcraft)return;b.setPointerCapture(e.pointerId);brakePointers.add(e.pointerId);sync(e);};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,e=>{brakePointers.delete(e.pointerId);sync(e);});
 b.addEventListener('contextmenu',e=>e.preventDefault());
}

// Hold-to-trim: a finger on ▲ turns the trim wheel nose up, ▼ nose down, at the trim's fixed rate; lifting, cancelling
// or losing the pointer stops it where it is. The value between them is the readout and resets to neutral.
for(const [id,v] of [['trim-up',1],['trim-down',-1]]){
 const b=$(id),sync=e=>{touch.trim=THREE.MathUtils.clamp([...trimPointers.values()].reduce((a,b)=>a+b,0),-1,1);b.classList.toggle('active',[...trimPointers.values()].includes(v));queueControls(e.timeStamp/1000);};
 b.onpointerdown=e=>{e.preventDefault();if(paused||dialog.open||flight.state.crashed||!hasPitchTrim(flight.type))return;b.setPointerCapture(e.pointerId);trimPointers.set(e.pointerId,v);sync(e);};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,e=>{trimPointers.delete(e.pointerId);sync(e);});
 b.addEventListener('contextmenu',e=>e.preventDefault());
}

// The navigation map: the world's own height function (as rendering and collisions use), every airport and named
// region, and the route to the destination, which is the mission's field during a mission and the selected field
// otherwise (navigationDestination). It points the way; it never steers or moves the aircraft.
const flightTrail=[];let trailClock=0;const trailOrigin=flight.state.position.clone();
const miniFraming={framing:FRAMINGS.includes(settings.mapFraming)?settings.mapFraming:'route',zoom:THREE.MathUtils.clamp(Number(settings.mapZoom)||3,0,ZOOM_SPANS.length-1)};
const chartFraming={framing:'route',zoom:ZOOM_SPANS.length-1};
miniMap=new NavigationMap($('mini-map'),{heightAt:world.heightAt,compact:true,quality:settings.quality});
let lastNav='',mapDrawMs=0;
// During a catalog mission the map points at the next objective (src/mission-map.js), the destination field otherwise.
const navTarget=()=>(activities.kind==='mission'?missionNavTarget(missionRun):null)??navigationDestination(airportState());
const navScene=(framing,budget)=>{const s=flight.state;return{framing,aircraft:{x:s.position.x,z:s.position.z,heading:s.heading},destination:navTarget(),mission:activities.kind==='mission'?missionMapScene(missionRun):null,trail:[trailOrigin,...flightTrail],budget};};
// Read-only ground motion comes from the shared flight-path contract, including wind, hover and ground rolls.
const navReadout=()=>{const n=navigationReadout({position:flight.state.position,heading:flight.state.heading,groundVelocity:groundVelocity(flight.state,flight.type)},navTarget());
 // Groundspeed follows Settings → Units; distances stay in nautical miles.
 if(settings.units==='metric'&&n.groundSpeed!==null)n.groundSpeedText=withUnit('speed',n.groundSpeed,'metric');return n;};
function setMapFraming(next){Object.assign(miniFraming,next);if(miniFraming.framing!=='free'){settings.mapFraming=miniFraming.framing;settings.mapZoom=miniFraming.zoom;saveSettings();}drawMap();}
function cycleMapFraming(){const i=FRAMINGS.indexOf(miniFraming.framing);setMapFraming({framing:FRAMINGS[(i+1)%FRAMINGS.length]});toast(`Map · ${FRAMING_LABELS[miniFraming.framing].toLowerCase()} view`);}
function zoomMap(direction){if(!settings.showMap)toggleMap();if(miniMap.view)setMapFraming(zoomFrom(miniFraming,miniMap.view,direction));}
function drawMap(){
 if(!settings.showMap)return;
 const t0=performance.now();miniMap.draw(navScene(miniFraming));mapDrawMs=performance.now()-t0;
 const n=navReadout(),d=navTarget();
 const text=`${d?.ident}|${n.bearingText}|${n.distanceText}|${n.trackText}|${n.groundSpeedText}|${miniFraming.framing}|${d?.mission}`;
 $('map-nav-arrow').style.transform=`rotate(${n.relative??0}rad)`;
 if(text!==lastNav){lastNav=text;$('map-nav-ident').textContent=d?d.ident:'—';$('map-nav-bearing').textContent=d?`${n.bearingText}°`:'';$('map-nav-distance').textContent=n.distanceText;$('map-track').textContent=n.trackText;$('map-groundspeed').textContent=n.groundSpeedText;
  $('map-nav').setAttribute('aria-label',d?`${d.objective?'Next objective':d.mission?'Landing mission at':'Navigate to'} ${d.name}: bearing ${n.bearingText} degrees, ${n.distanceText.replace('NM','nautical miles')}`:'No destination');
  $('map-framing-label').textContent=FRAMING_LABELS[miniFraming.framing];$('map-framing').setAttribute('aria-label',`Map framing: ${FRAMING_LABELS[miniFraming.framing]}. Change framing`);
  $('mini-map').setAttribute('aria-label',d?`Navigation map, ${FRAMING_LABELS[miniFraming.framing].toLowerCase()} view: aircraft and ${d.name}`:'Navigation map');}
}
// The live runway wind: the instantaneous sample on the mission's locked runway while one flies, otherwise the
// selected runway, in the map row and the mission card. Text names head/tail and the side; the arrow points downwind.
let lastWindReadout='';
function updateWindReadout(){
 const f=readoutField(selection,landing),r=windReadout(flight.sampleWind(),f),text=`${f.id}|${r.runway}|${r.text}|${r.tone}|${r.arrow===null?'':r.arrow.toFixed(2)}`;
 if(text===lastWindReadout)return;lastWindReadout=text;
 $('map-wind-arrow').style.transform=`rotate(${r.arrow??0}rad)`;$('map-wind-arrow').classList.toggle('calm',r.arrow===null);
 $('map-wind-runway').textContent=`${f.ident} ${r.runway}`;$('map-wind-text').textContent=r.text==='Calm'?'Wind calm':`Now ${r.text}`;$('map-wind-text').className=`wind-${r.tone}`;
 $('map-wind').setAttribute('aria-label',`Wind now on ${f.name} runway ${r.runway}: ${r.words}`);
 $('landing-wind').innerHTML=`<span>Wind now</span> <span class="wind-${r.tone}">${r.text==='Calm'?'calm':r.text}</span>`;$('landing-wind').setAttribute('aria-label',`Wind now on runway ${r.runway}: ${r.words}`);
}
// The airspeed envelope (src/airspeed-envelope.js): read-only bands on the fixed-wing tape, and a latched low / high /
// overspeed state that is off on the ground, after a crash, while paused, under a dialog and once a mission is over.
const airspeedMonitor=new AirspeedMonitor();let lastBands=null,lastAirspeed='';
function updateAirspeed(s,speed,active){
 const e=airspeedEnvelope(flight.type,s.flaps,s),state=airspeedMonitor.update(s,flight.type,active),bands=e?`${flight.type.id}|${e.stall}`:'';
 $('speed-marker').style.left=`${e?tapeLayout(e,speed).marker:Math.min(96,speed/flight.type.speedScale*100)}%`;
 if(bands!==lastBands){lastBands=bands;const t=e&&tapeLayout(e,0),band=(id,from,to)=>{const b=$(id);b.hidden=!e;if(e){b.style.left=`${from}%`;b.style.width=`${to-from}%`;}};
  band('band-stall',0,t?.stall);band('band-low',t?.stall,t?.low);band('band-caution',t?.caution,t?.overspeed);band('band-over',t?.overspeed,100);}
 if(state!==lastAirspeed){lastAirspeed=state;$('airspeed-label').textContent=AIRSPEED_LABELS[state];const c=$('airspeed-instrument').classList;for(const k of ['low','high','overspeed'])c.toggle(k,state===k);}
 return state;
}
// The tower on the radio (src/atc.js): departure, arrival and landing calls at every field, traffic advisories for the
// circuit aircraft and the hub's airliners, and their clearances overheard. Text only; the log keeps the last calls.
const atc=new AirTraffic({fields:AIRPORTS,heightAt:world.heightAt});
const radioStorage=browserStorage();let radioShown=radioStorage?.getItem('aeronaut-radio')!=='off',radioClock=0,radioKey='';
const towerName=a=>`${a.name.replace(/ (Regional|International|Lakeside|Meadow|Field|Côte|Estuary)$/,'')} Tower`;
// (Map here would be lucide's icon: the cache is a plain object.)
const circuitRoutes={};
function circuitOf(a){if(!(a.id in circuitRoutes))circuitRoutes[a.id]=circuitRoute(a);return circuitRoutes[a.id];}
// The other aircraft within earshot: where each is, what it is doing and the call it makes as it starts a phase.
function aiTraffic(){
 const p=flight.state.position,out=[];
 for(const a of AIRPORTS){
  const d=Math.hypot(p.x-a.x,p.z-a.z);if(d>20000)continue;const tw=towerName(a);
  if(a.parallel){for(const r of HUB_TRAFFIC){const pose=trafficPose(r,frameTime);if(!pose.shown)continue;const rwy=r.name.split(' ')[1],centre=rwy.endsWith('L')?a.parallel.cross:0,ph=routePhase(r,frameTime,undefined,centre),[x,z]=fieldToWorld(a,pose.cross,pose.along);
   const name=`Airliner ${r.name.startsWith('arrival')?'inbound':'departing'} ${rwy}`;out.push({name,x,y:a.elevation+pose.y,z,phase:ph.phase,leg:ph.leg,runway:rwy,station:tw,field:a.id,call:d<15000?overheardCall(name,ph.phase,rwy,tw,ph.since):null});}}
  else{const r=circuitOf(a);if(!r)continue;const pose=circuitPose(r,frameTime),ph=routePhase(r,frameTime),[x,z]=fieldToWorld(a,pose.cross,pose.along),rwy=r.dir===1?a.runway:a.reciprocal,name=aircraftType(r.type).name;
   out.push({name,x,y:a.elevation+pose.y,z,phase:ph.phase,leg:ph.leg,runway:rwy,station:tw,field:a.id,call:d<8000?overheardCall(name,ph.phase,rwy,tw,ph.since):null});}
 }
 return out;
}
// The taxi guide (src/taxi-guide.js): the cleared route from the stand to the holding point, drawn until take-off clearance.
const taxiGuide=createTaxiGuide(scene,signalColor);let taxiShown=null;
function taxiWorld(field,route){const at=p=>{const [x,z]=route.world(p);return [x,world.heightAt(x,z)+0.25,z];};const hold=at(route.hold),lineUp=at(route.lineUp),d=[lineUp[0]-hold[0],lineUp[2]-hold[2]],l=Math.hypot(...d)||1;
 return{points:route.points.map(at),hold,lineUp,across:[-d[1]/l,d[0]/l]};}
function transmitRadio(){if(atc.transmit(flight.state.flightTime)){radioKey='';updateRadio();return true;}return false;}
function placeRadio(){const r=$('radio'),p=document.querySelector('.mission-panel');if(!r||!p)return;const under=document.body.classList.contains('glass-hud')&&!$('mission-guidance').hidden&&p.offsetHeight>0;r.style.top=under?`${p.offsetTop+p.offsetHeight+10}px`:'';}
function updateRadio(){placeRadio();
 const s=flight.state,live=!paused&&!dialog.open&&!menuState.open&&!activities.finished,dt=Math.max(0,s.flightTime-radioClock);radioClock=s.flightTime;
 if(live)atc.update(s,{time:s.flightTime,dt,type:flight.type,wind:flight.windSnapshot().config,traffic:aiTraffic()});
 missionRun.setContext({taxiCleared:!!atc.taxi&&atc.phase!=='stand',atHold:!!atc.taxi&&atc.phase==='parked',clearedTakeoff:atc.clearedTakeoff,calledInbound:!!atc.calledInbound,clearedLand:atc.clearedLand,phase:atc.phase,mayday:!!atc.mayday,divertField:emergencyDivert});
 const snap=atc.snapshot(),last=snap.log.at(-1),cs=callsign(flight.type);
 const guide=atc.taxi&&!atc.clearedTakeoff&&['stand','taxi','parked'].includes(atc.phase)?atc.taxi:null;
 if(guide!==taxiShown){taxiShown=guide;if(guide)taxiGuide.show(taxiWorld(atc.field,guide));else taxiGuide.hide();sceneDirty=true;}
 const show=radioShown&&settings.showHud&&(snap.log.length>0||!!snap.prompt)&&!menuState.open;
 const key=`${show}|${snap.log.length}|${last?.time}|${snap.station?.name}|${snap.phase}|${snap.prompt?.id}|${snap.holding}`;if(key===radioKey)return;radioKey=key;
 $('radio').hidden=!show;if(!show)return;
 const tx=$('radio-transmit');tx.hidden=!snap.prompt;if(snap.prompt)$('radio-prompt-text').textContent=snap.prompt.text;tx.classList.toggle('mayday',snap.prompt?.id==='mayday');
 $('radio-station').textContent=snap.station?snap.station.name.toUpperCase():'—';$('radio-freq').textContent=snap.station?snap.station.freq:'';
 $('radio-phase').textContent=snap.holding?'Holding':({stand:'At the stand',taxi:'Taxi · hold short',parked:'On the ground',departure:'Departure',enroute:'En route',arrival:'Inbound',final:'Final',landed:'Landed'})[snap.phase]??'';
 $('radio-log').innerHTML=snap.log.slice(-3).map((m,i,all)=>`<li class="${m.from}${i===all.length-1?' latest':''}"><b>${m.from==='pilot'?cs.short:m.station}</b><span>${m.text}</span></li>`).join('');
}
$('radio-toggle').onclick=()=>{radioShown=!radioShown;try{radioStorage?.setItem('aeronaut-radio',radioShown?'on':'off');}catch{}$('radio-toggle').setAttribute('aria-pressed',String(radioShown));radioKey='';updateRadio();toast(radioShown?'Radio on · the tower talks you through departures and arrivals':'Radio off');};
$('radio-toggle').setAttribute('aria-pressed',String(radioShown));$('radio-transmit').onclick=()=>transmitRadio();
// A departure from the stand: parked on the apron with a taxi clearance to ask for and the route drawn once it is given.
function placeAtStand(field){
 const route=taxiRoute(field);if(!route||flight.type.flight.rotorcraft)return false;
 const [x,z]=route.world(route.stand);flight.runwayStart(x,world.heightAt(x,z)+(flight.type.groundClearance??2.8),z,field.heading+route.stand.yaw+Math.PI);resetTouchdown();trailOrigin.copy(flight.state.position);initialCamera=true;sceneDirty=true;
 atc.parkAtStand(field,route);radioKey='';updateRadio();return true;
}
function standStart(field=selection.field){
 runwayStart(field);if(!placeAtStand(field))return false;
 toast(`${field.name} · at the stand`,'',`Press X to call ${field.name.split(' ')[0]} Ground for taxi · follow the line to the holding point`);return true;
}
// The TERRAIN warning (src/terrain-alert.js): a bounded look-ahead along the actual travel over world.heightAt,
// resampled at most four times a flight second. Read-only; runway approaches and takeoffs at any field stay quiet.
const terrainAlert=new TerrainAlert(world.heightAt);let terrainView=terrainAlert.view();
let lastAssist=true,lastUi=0,lastFps=performance.now(),fpsFrames=0;
// First-flight coach (src/first-flight.js): one step at a time in the notice slot, only while free flight is live, and
// out of the way of every warning or notice. Finishing shows a short wrap-up with a way into Explore.
const coach=new FirstFlightCoach();let coachDoneUntil=0,coachShown='';
// The flight-deck tour (src/hud-tour.js): once, the first time a free flight shows the glass HUD, before the coach. The
// flight holds still behind it without the pause card.
let tourChecked=false,tourForced=false,tourPaused=false;
const hudTour=createHudTour(document.body,{context:()=>({heli:!!flight.type.flight.rotorcraft,touch:!!globalThis.matchMedia?.('(pointer: coarse)').matches}),
 enter:()=>{tourPaused=paused;paused=true;clearControls();closeHeadingSelect();altitudeControls?.close();$('pause-overlay').hidden=true;sceneDirty=true;},
 exit:()=>{paused=tourPaused;sceneDirty=true;$('world').focus({preventScroll:true});},done:()=>markTourDone()});
function maybeTour(){
 if(tourChecked||!settings.glassHud||settings.hudMode==='clean'||menuState.open||dialog.open||paused||photoMode.active||replay.active||hudTour.isOpen())return;
 if(activities.kind!=='free'||landing.status!=='idle'||flight.state.crashed||document.hidden)return;
 if(!tourForced&&tourDone()){tourChecked=true;return;}
 if(flight.state.flightTime<1)return;
 tourChecked=true;tourForced=false;hudTour.open();}
function updateCoach(notice){
 const s=flight.state,heli=!!flight.type.flight.rotorcraft,touch=!!globalThis.matchMedia?.('(pointer: coarse)').matches;
 const live=!paused&&!dialog.open&&!document.hidden&&!s.crashed&&!s.grounded&&activities.kind==='free'&&landing.status==='idle'&&course.status==='idle';
 if(coach.update(s,live)==='finished')coachDoneUntil=performance.now()+9000;
 const v=coach.view({heli,touch,aerobatic:!!flight.type.flight.aerobatic}),done=!v&&performance.now()<coachDoneUntil,show=!notice&&!flight.gearWarning&&live&&(!!v||done);
 const key=show?(v?`${v.id}|${flight.type.id}|${touch}`:'done'):'';if(key===coachShown)return;coachShown=key;
 $('coach').hidden=!show;if(!show)return;
 $('coach-count').textContent=v?`${v.index+1} of ${v.total}`:'Done';$('coach-title').textContent=v?v.title:'You have the aircraft.';
 $('coach-text').textContent=v?v.text:`Explore holds every aircraft, airfield and mission. ${heli?'Hover hold':'Flight assist'} (${touch?'Take control':'Space'}) takes over whenever you want a break.`;
 $('coach-pips').querySelectorAll('i').forEach((p,i)=>p.className=!v||i<v.index?'done':i===v.index?'now':'');
 $('coach-skip').textContent=v?'Skip tips':'Close';$('coach-explore').hidden=!!v;}
// Phone gear and flaps (the throttle cell that holds them on desktops is hidden there). GEAR outlines the gear button.
let touchConfigShown='';
function updateTouchConfig(s){const warn=!!flight.gearWarning&&!activities.finished,key=`${s.gearDown}|${s.flaps}|${warn}`;if(key===touchConfigShown)return;touchConfigShown=key;
 $('touch-gear-state').textContent=s.gearDown?'DOWN':'UP';$('touch-gear').classList.toggle('active',!!s.gearDown);$('touch-gear').classList.toggle('warn',warn&&!s.gearDown);$('touch-gear').setAttribute('aria-label',`Landing gear ${s.gearDown?'down':'up'}. Tap to ${s.gearDown?'raise':'lower'}`);
 $('touch-flaps-state').textContent=`${s.flaps*15}°`;$('touch-flaps').classList.toggle('active',s.flaps>0);$('touch-flaps').setAttribute('aria-label',`Flaps ${s.flaps*15}°. Tap for the next setting`);}
// Instrument unit labels (src/units.js); values follow in updateUI.
function applyUnits(){const u=settings.units;$('unit-speed').textContent=unitLabel('speed',u,true);$('unit-altitude').textContent=unitLabel('altitude',u,true);$('unit-climb').textContent=unitLabel('climb',u,true);$('agl-unit').textContent=unitLabel('altitude',u);$('unit-wind').textContent=unitLabel('speed',u,true);lastWindCell='';altitudeControls?.applyUnits();lastNav='';}
// Wind instrument: the wind against the nose (src/relative-wind.js), so gusts and drift read without the map.
let lastWindCell='',windArrowAngle=0;
function updateWindCell(s){const u=settings.units,w=relativeWind(s.windVelocity,s.heading),text=relativeWindText(w,u),speed=w.calm?'0':String(measure('speed',w.speed,u));
 // Unwrapped against the last angle so the eased arrow always turns the short way round.
 if(!w.calm){windArrowAngle+=Math.atan2(Math.sin(w.arrow-windArrowAngle),Math.cos(w.arrow-windArrowAngle));$('wind-rel-arrow').style.transform=`rotate(${windArrowAngle}rad)`;}const key=`${speed}|${text}|${u}`;if(key===lastWindCell)return;lastWindCell=key;
 $('wind-speed').textContent=speed;$('wind-parts').textContent=text.replace('Cross ','');$('wind-instrument').title=text;$('wind-rel-arrow').classList.toggle('calm',w.calm);$('wind-instrument').setAttribute('aria-label',relativeWindLabel(w,u));}
function updateUI(time){
 autopilotPanel.update();pfd.update();hfd.update();systemsPanel.update();airPanel.update();if(atmosphere.windshear&&!lastWindshear)toast('WINDSHEAR · full power, pitch 15°, wings level');lastWindshear=atmosphere.windshear;navRadio.update();if(settings.glassHud)glassHud.update();
 const s=flight.state,h=!!flight.type.flight.rotorcraft;const speed=(s.airspeed??s.speed)*1.94384,alt=s.position.y*3.28084,heading=(s.heading*180/Math.PI+360)%360,vsi=Math.round(s.verticalSpeed*196.85/10)*10;
 updateWindCell(s);$('g-force').textContent=(Math.abs(s.gForce)<0.05?0:s.gForce).toFixed(1);$('g-force-instrument').classList.toggle('overload',s.gForce>6);
 const u=settings.units;$('speed').textContent=formatMeasure('speed',s.airspeed??s.speed,u);$('altitude').textContent=formatMeasure('altitude',s.position.y,u);$('agl').textContent=formatMeasure('altitude',s.position.y-world.heightAt(s.position.x,s.position.z),u);$('heading').textContent=String(Math.round(heading)%360).padStart(3,'0');$('vertical-speed').textContent=formatMeasure('climb',s.verticalSpeed,u,{sign:true});$('vertical-state').textContent=Math.abs(vsi)<50?(h&&(groundTrack(s,flight.type)?.speed??0)<.5?'Hovering':'Level flight'):vsi>0?'Climbing':'Descending';$('heading-cardinal').textContent=['N','NE','E','SE','S','SW','W','NW'][Math.round(heading/45)%8];$('throttle-value').textContent=`${Math.round(s.throttle*100)}%${s.afterburner?' · AB':''}`;$('touch-power-label').textContent=h?'Collective':'Power';$('touch-power-value').textContent=`${Math.round(s.throttle*100)}%${s.afterburner?' AB':''}`;$('throttle-slider').value=s.throttle*100;$('gear-state').textContent=h||flight.type.fixedGear?'FIXED':s.gearDown?'DOWN':'UP';$('gear-btn').classList.toggle('active',s.gearDown);$('flaps-state').textContent=h||flight.type.noFlaps?'N/A':`${s.flaps*15}°`;$('flaps-btn').classList.toggle('active',s.flaps>0);updateTouchConfig(s);updateTrim();$('flight-timer').textContent=formatTime(s.flightTime);$('map-distance').textContent=`${(s.distance/1852).toFixed(1)} NM`;$('attitude-inner').style.transform=`rotate(${-s.bank*180/Math.PI}deg) translateY(${s.pitch*45}px)`;
 if(lastAssist!==s.autopilot){lastAssist=s.autopilot;updateAssist();}
 updateHeadingBug();
 $('gear-warning').hidden=!flight.gearWarning||activities.finished;
 const stalled=s.stalled&&!activities.finished&&!s.grounded&&!s.crashed&&!paused&&!dialog.open;
 const overspeed=updateAirspeed(s,speed,!paused&&!dialog.open&&!activities.finished)==='overspeed';
 const terrain=terrainView=terrainAlert.update(s,flight.type,activities.finished);
 const reminder=altitudeReminder.update(s,{suspended:paused||dialog.open||document.hidden,finished:activities.finished});
 const reminderNotice=altitudeReminderNotice(reminder,settings.units);altitudeControls?.refresh();
 let notice='';if(stalled)notice=flight.type.noEngine?'STALL · Lower the nose and regain airspeed':'STALL · Add power and regain airspeed';else if(terrain.level!=='clear')notice=terrainNotice(terrain.level,h);else if(overspeed)notice=OVERSPEED_NOTICE;else if(reminderNotice)notice=reminderNotice;else if(s.grounded&&!h&&s.brake>0.02)notice='Wheel brakes on · release to roll';else if(aerotow.phase==='towing')notice=s.grounded?'On tow · The tug pulls you down the runway: ease the stick back near 41 kt':'On tow · Keep the tug just above the nose · Y releases the rope';else if(s.grounded&&landing.status==='idle')notice=h?'On the ground · Raise collective to lift vertically':flight.type.noEngine?'Gliding · No engine: land straight ahead':'On the ground · Add power and pitch up to take off';
 if(activities.finished)notice='';
 const overspeedShown=notice===OVERSPEED_NOTICE;
 $('altitude-notice-ack').hidden=!reminderNotice||notice!==reminderNotice;
 $('flight-notice').classList.toggle('altitude-notice',!!reminderNotice&&notice===reminderNotice);
 if(notice!==lastNotice){lastNotice=notice;$('flight-notice-text').textContent=notice;$('flight-notice').classList.toggle('visible',!!notice);$('flight-notice').classList.toggle('warning',stalled||terrain.level==='warning'||overspeedShown);$('flight-notice').classList.toggle('caution',!stalled&&terrain.level==='caution');$('flight-notice').classList.toggle('stall',stalled);$('flight-notice').classList.toggle('overspeed',overspeedShown);}
 maybeTour();updateCoach(notice);updateLandingUI();updateWindReadout();updateRadio();
 if(s.crashed&&!lastCrash&&activities.kind==='free'){lastCrash=true;showCrashDebrief();$('sim-status').textContent='Flight ended';}
 drawMap();drawChart();
}
// Free-flight crash card: what the impact broke, measured against this aircraft's own landing limits.
function showCrashDebrief(){const s=flight.state,t=s.touchdown,p=t?.position,d=crashDebrief(t,flight.type,{water:!!p&&world.heightAt(p.x,p.z)<=10.2,touch:!!globalThis.matchMedia?.('(pointer: coarse)').matches,units:settings.units});
 $('crash-eyebrow').textContent=`Flight ended · ${flight.type.name}`;$('crash-title').textContent=d.title;$('crash-advice').textContent=d.advice;
 const num=(v,u)=>u==='m/s'?v.toFixed(1):v.toLocaleString('en');$('crash-metrics').innerHTML=d.metrics.map(m=>`<div class="${m.over?'over':''}"><dt>${m.label}</dt><dd>${num(m.value,m.unit)}<small>${m.unit==='°'?'°':` ${m.unit}`}</small></dd><span>${m.over?'Over':'Limit'} ${num(m.limit,m.unit)}${m.unit==='°'?'°':''}</span></div>`).join('');
 $('crash-summary').textContent=`${formatTime(s.flightTime)} flown · ${(s.distance/1852).toFixed(1)} NM`;$('crash-practice').hidden=d.kind!=='landing';$('crash-overlay').hidden=false;}
// Main menu (src/main-menu.js): the game opens here. The flight is held still with the selected aircraft parked on the
// selected runway; the camera circles it slowly, framed beside the menu. Any flight start from elsewhere leaves the menu.
const menuState={open:false,parking:false,parkedAt:'',radius:{},hangar:null,hangarKey:'',shot:0,shotStart:0};
const menuReducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const shotSeconds=()=>menuReducedMotion?.matches?16:9;
const mainMenu=createMainMenu($('menu-root'),{fleet:FLEET,aircraft:()=>flight.type,airport:()=>({name:selection.airport.name,ident:selection.airport.ident,runway:selection.runway}),
 units:()=>settings.units,flights:()=>savedFlights,records:()=>landingRecords,formatTime,
 selectAircraft:id=>{menuState.parking=true;setAircraft(id);menuState.parking=false;parkForMenu();menuState.shot=0;menuState.shotStart=frameTime;mainMenu.cut();},weather:()=>`${weatherData[settings.weather].label} · ${weatherData[settings.weather].time}`,environment:()=>showDialog('environment'),
 takeOff:()=>{closeMainMenu();runwayStart(selection.field);},airStart:()=>{closeMainMenu();restart(false);},
 mission:kind=>{closeMainMenu();showDialog(kind);},school:()=>{const s=schoolSummary(missionProgress);return{passed:s.passed,total:s.total,graduated:s.graduated,next:s.next?`Lesson ${s.next.lesson} · ${s.next.name}`:null};},openSchool:()=>{closeMainMenu();showDialog('school');},daily:()=>{const v=dailyView(dailyRecords,daily.key);return{title:v.title,mission:v.mission.name,kind:MISSION_KINDS[v.kind].label,aircraft:aircraftType(v.aircraft).name,best:v.best?v.best.score:null,stars:v.best?.stars??0,streak:v.streak};},dailyStart:()=>{closeMainMenu();startDaily();},career:()=>{const v=careerView(career,missionProgress);return{name:v.name,rank:v.rank.title,balance:formatMoney(v.balance),points:v.points,ratings:v.ratingsEarned,ratingsTotal:v.ratings.length,owned:v.owned,fleetSize:v.fleetSize,missions:v.missions,missionsTotal:v.missionsTotal};},careerScreen:()=>{closeMainMenu();showDialog('career');},missionHub:()=>missionHub.open(),catalog:()=>({count:MISSIONS.length,kinds:Object.values(MISSION_KINDS).map(k=>`${k.label.toLowerCase()}s`)}),missions:()=>{closeMainMenu();showDialog('missions');},settings:()=>showDialog('settings'),log:()=>showDialog('logbook'),explore:()=>showDialog('explore'),worldMap:()=>worldMap.open(),showroom:()=>showroom.open(),whatsNew:()=>whatsNew.open()});
// The world map selector (src/world-map-screen.js), opened from the menu: choose a field and runway, the time of day and weather.
// The hangar is not drawn while it covers the screen; choosing a field reparks the aircraft there.
const worldMap=createWorldMap($('menu-root'),{selected:()=>({id:selection.id,runway:selection.runway}),aircraft:()=>({id:flight.type.id,name:flight.type.name}),units:()=>settings.units,
 weathers:()=>Object.entries(weatherData).map(([id,w])=>({id,...w})),weather:()=>settings.weather,setWeather:v=>setWeather(v,false),
 choose:(id,runway)=>{selection.select(id,runway);if(menuState.open){if(menuState.parkedAt!==`${selection.id}|${selection.runway}|${flight.type.id}`){parkForMenu();menuState.shot=0;menuState.shotStart=frameTime;mainMenu.cut();}mainMenu.refresh();$('menu-airport').focus({preventScroll:true});}sceneDirty=true;},
 fly:(id,runway)=>{selection.select(id,runway);closeMainMenu();runwayStart(selection.field);},
 heightAt:world.heightAt,rotorcraft:()=>!!flight.type.flight.rotorcraft,aircraftName:id=>FLEET[id]?.name??id,missionBest:id=>missionProgress[id]??null,
 mission:id=>{closeMainMenu();briefMission=id;showDialog('mission');},airStart:(x,y,z,heading)=>airStartAt(x,y,z,heading),
 closed:()=>{sceneDirty=true;mainMenu.refresh();$('menu-airport').focus({preventScroll:true});}});
// The aircraft showroom (src/showroom.js), from the main menu: the fleet in a studio, its specs, liveries and price.
function menuAircraft(id){if(id===flight.type.id)return;menuState.parking=true;setAircraft(id);menuState.parking=false;if(menuState.open){parkForMenu();menuState.shot=0;menuState.shotStart=frameTime;mainMenu.cut();}}
const showroom=createShowroom($('menu-root'),{fleet:FLEET,create:id=>createAircraft(id),theme:id=>loadAircraftTheme(id),
 saveTheme:(id,theme)=>{saveAircraftTheme(id,theme);if(id===flight.type.id){aircraft.paint.apply(theme);sceneDirty=true;}},career:()=>career,units:()=>settings.units,current:()=>flight.type.id,
 choose:id=>{menuAircraft(id);mainMenu.refresh();sceneDirty=true;$('menu-takeoff').focus({preventScroll:true});if(welcomeJourney){welcomeJourney=false;worldMap.open();}},
 paint:id=>{welcomeJourney=false;menuAircraft(id);mainMenu.refresh();showDialog('appearance');},closed:()=>{welcomeJourney=false;sceneDirty=true;mainMenu.refresh();},
 buy:id=>{const r=buyAircraft(career,id);if(r.ok){career=r.career;saveCareer(career);mainMenu.refresh();}return r;},
 notes:id=>pilotNotes(FLEET[id],{airports:AIRPORTS,missions:MISSIONS,suit:suitability},settings.units),
 audio:{enabled:()=>audio.enabled,start:()=>audio.start(),stop:()=>{if(audio.enabled&&settings.muted)audio.toggle();}}});
// The missions hub (src/mission-hub.js): the menu's Missions choice (or N) opens every catalog mission as a board of
// route cards; a card's brief, today's challenge, the school and practice open from it.
const missionHub=createMissionHub($('menu-root'),{missions:MISSIONS,progress:()=>missionProgress,current:()=>flight.type.id,
 charters:()=>charterJobs.map(j=>({mission:j.mission,pay:formatMoney(j.pay),flown:charterState.flown?.[j.id]??null})),payOf:m=>cardPayText(career,m),
 brief:id=>{closeMainMenu();briefMission=id;showDialog('mission');},map:id=>{worldMap.open();worldMap.showMission(id);},
 daily:()=>{const v=dailyView(dailyRecords,daily.key);return{title:v.title,mission:v.mission.name,kind:MISSION_KINDS[v.kind].label,aircraft:aircraftType(v.aircraft).name,best:v.best?v.best.score:null,streak:v.streak};},dailyStart:()=>{closeMainMenu();startDaily();},
 school:()=>{const s=schoolSummary(missionProgress);return{passed:s.passed,total:s.total,graduated:s.graduated,next:s.next?`Next: lesson ${s.next.lesson} · ${s.next.name}`:null};},openSchool:()=>{closeMainMenu();showDialog('school');},
 practice:kind=>{closeMainMenu();showDialog(kind);},catalog:()=>{closeMainMenu();showDialog('missions');},closed:()=>{sceneDirty=true;mainMenu.refresh();}});
// The first-run welcome (src/welcome.js): over the main menu on a first visit (or ?welcome). Learn to fly opens the
// flight school's first lesson, Just fly the showroom and then the world map, Explore the world the world map.
let welcomeJourney=false;
// What's new (src/whats-new.js): a returning pilot's first menu after a new edition, and the brand's pill.
const whatsNew=createWhatsNew($('menu-root'),{closed:()=>{sceneDirty=true;$('menu-takeoff')?.focus({preventScroll:true});},act:action=>{sceneDirty=true;
 if(action==='tour'){tourChecked=false;tourForced=true;closeMainMenu();runwayStart(selection.field);}
 else if(action==='map')worldMap.open();else if(action==='showroom')showroom.open();
 else if(action==='school'){closeMainMenu();showDialog('school');}else if(action==='missions'){closeMainMenu();showDialog('missions');}
 else if(action==='environment')showDialog('environment');else if(action==='explore')showDialog('explore');}});
const welcome=createWelcome($('menu-root'),{name:()=>career.name,choose:(path,name)=>{markWelcomed();markWhatsNewSeen();
 if(name){career=renamePilot(career,name);saveCareer(career);}mainMenu.refresh();sceneDirty=true;
 if(path==='learn'){const lesson=missionById('lesson-1-taxi-and-take-off');menuAircraft(lesson.aircraft.recommended);closeMainMenu();briefMission=lesson.id;showDialog('mission');}
 else if(path==='fly'){welcomeJourney=true;showroom.open();}
 else if(path==='explore')worldMap.open();
 else $('menu-takeoff').focus({preventScroll:true});}});
// A free-flight start in the air anywhere (the world map's air start): at cruise (hovering in a rotorcraft), flight assist on.
function airStartAt(x,y,z,heading){closeMainMenu();cancelLanding(false);restart(false);const f=flight.type.flight,rotor=!!f.rotorcraft,s=flight.state,speed=rotor?0:f.cruiseSpeed;
 s.position.set(x,y,z);Object.assign(s,{heading,pitch:0,bank:0,verticalSpeed:0,speed,throttle:rotor?f.hoverCollective:f.cruiseThrottle,spool:rotor?f.hoverCollective:f.cruiseThrottle,gearDown:rotor||!!flight.type.fixedGear,flaps:0,rotorSpeed:rotor?1:0});
 s.velocity.set(Math.sin(heading)*speed,0,-Math.cos(heading)*speed);flight.setQuaternion();flight.syncAirspeed();flightMaxAlt=s.position.y;trailOrigin.copy(s.position);flightTrail.length=0;initialCamera=true;sceneDirty=true;}
function parkForMenu(){menuState.parking=true;runwayStart(selection.field);menuState.parking=false;menuState.parkedAt=`${selection.id}|${selection.runway}|${flight.type.id}`;buildMenuHangar();sceneDirty=true;}
// The hangar set (src/menu-hangar.js) stands around the parked aircraft while the menu is open.
function aircraftRadius(){const id=flight.type.id;if(!menuState.radius[id]){menuBox.setFromObject(aircraft.group);menuState.radius[id]=Math.max(4,menuBox.getBoundingSphere(menuSphere).radius);}return menuState.radius[id];}
function buildMenuHangar(){
 const s=flight.state,key=`${menuState.parkedAt}|${settings.quality}|${stageWidth}x${stageHeight}`;if(menuState.hangar&&menuState.hangarKey===key)return;
 disposeMenuHangar();aircraft.group.position.copy(s.position);aircraft.group.quaternion.copy(s.quaternion);
 const h=menuState.hangar=createMenuHangar(aircraftRadius(),{quality:settings.quality,width:stageWidth,height:stageHeight,layer:MENU_LAYER});
 h.group.position.set(s.position.x,world.heightAt(s.position.x,s.position.z),s.position.z);h.group.rotation.y=-s.heading;scene.add(h.group);menuState.hangarKey=key;
 // Only the set is drawn under the menu: the hangar, the aircraft and the lights share a camera layer, so trees and
 // terrain outside never show through and the menu renders a fraction of the world's cost.
 scene.traverse(o=>{if(o.isLight)o.layers.enable(MENU_LAYER);});aircraft.group.traverse(o=>o.layers.enable(MENU_LAYER));camera.layers.set(MENU_LAYER);
}
function disposeMenuHangar(){menuState.hangar?.dispose();menuState.hangar=null;menuState.hangarKey='';camera.layers.set(0);}
const MENU_LAYER=5;
function openMainMenu(){
 if(menuState.open)return;if(dialog.open)dialog.close();closeHeadingSelect();altitudeControls?.close();
 paused=false;$('pause-overlay').hidden=$('crash-overlay').hidden=$('landing-result').hidden=true;missionResultShown=false;
 menuState.open=true;menuState.shot=0;menuState.shotStart=frameTime;parkForMenu();document.body.classList.add('in-menu');clearControls();resize();mainMenu.open();
}
function closeMainMenu(){if(!menuState.open)return;menuState.open=false;worldMap.close(false);world.finish();disposeMenuHangar();document.body.classList.remove('in-menu');mainMenu.close();camera.clearViewOffset();resize();initialCamera=true;sceneDirty=true;$('sim-status').textContent='Live simulation';}
function leaveMenuForFlight(){if(menuState.open&&!menuState.parking)closeMainMenu();}
const menuBox=new THREE.Box3(),menuSphere=new THREE.Sphere(),menuLook=new THREE.Vector3(),menuOrigin=new THREE.Vector3(),menuUp=new THREE.Vector3(0,1,0);
function menuCamera(dt){
 // Directed shots (src/menu-hangar.js menuShot): front quarter, side profile, out of the door, cut in turn with a dip
 // to dark; each drifts slowly. Poses are in the hangar's frame, turned and moved to the parked aircraft.
 const s=flight.state,r=aircraftRadius(),portrait=camera.aspect<1,floor=menuState.hangar?menuState.hangar.group.position.y:world.heightAt(s.position.x,s.position.z);
 let elapsed=frameTime-menuState.shotStart;
 if(elapsed>shotSeconds()){menuState.shot=(menuState.shot+1)%MENU_SHOTS.length;menuState.shotStart=frameTime;elapsed=0;if(!menuReducedMotion?.matches)mainMenu.cut();}
 const pose=menuShot(menuState.shot,elapsed/shotSeconds(),r,s.position.y-floor,portrait);
 const place=(p,v)=>v.set(p.x,p.y,p.z).applyAxisAngle(menuUp,-s.heading).add(menuOrigin.set(s.position.x,floor,s.position.z));
 camera.up.set(0,1,0);camera.fov=pose.fov;place(pose.position,camera.position);camera.lookAt(place(pose.target,menuLook));
 const w=stageWidth,h=stageHeight;
 // Desktop puts the aircraft right of the menu's type; a phone lifts it above the buttons.
 // Tablet portraits carry a taller menu sheet, so the aircraft rides higher than on a phone.
 if(portrait)camera.setViewOffset(w,h,0,h*(w>550?.3:.17),w,h);else camera.setViewOffset(w,h,-w*.2,h*.02,w,h);
 camera.updateProjectionMatrix();
}
function updateCamera(dt){
 if(aircraft.crew)aircraft.crew.visible=view!=='cockpit'||menuState.open;
 if(menuState.open){menuCamera(dt);return;}
 if(photoMode.active){photoMode.place(camera,flight.state,aircraftRadius());camera.updateProjectionMatrix();return;}
 if(replay.active){replay.place(camera,dt);camera.updateProjectionMatrix();return;}
 // After a crash (src/crash-camera.js): pull out to a wide shot of the wreck field and circle it.
 if(crashCamera.update(paused?0:dt,camera,{crashed:flight.state.crashed,wreck:breakup.field??{centre:flight.state.position,radius:aircraftRadius()},scale:flight.type.cameraScale??1,heightAt:world.heightAt,wind:flight.state.windVelocity})){camera.fov=50;camera.updateProjectionMatrix();sceneDirty=true;return;}
 // The touchdown settle is added after aiming and taken off again first, so lagging views never accumulate it.
 camera.position.sub(settleOffset);settleOffset.set(0,0,0);
 const s=flight.state,scale=flight.type.cameraScale??1;horizontalEuler.set(0,-s.heading,0);horizontalQuat.setFromEuler(horizontalEuler);
 const heli=!!flight.type.flight.rotorcraft,free=flight.type.flight.aerobatic,frame=free?(initialCamera?followFrame.reset(s.quaternion):followFrame.update(s.quaternion,dt,s.bodyRates.pitch)):horizontalQuat;
 camera.up.set(0,1,0);if(free)camera.up.applyQuaternion(frame);
 if(view==='cockpit'){
  cockpit.userData.fit?.(camera.aspect);
  offset.fromArray(flight.type.cockpitOffset??[0,heli?0.65:1.05,heli?-1.25:-1.8]).applyQuaternion(s.quaternion);cockpitRig.position.copy(s.position).add(offset);cockpitRig.quaternion.copy(s.quaternion);
  headEuler.set(head.pitch+(cockpit.userData.eyePitch??0),head.yaw,0);headQuat.setFromEuler(headEuler);camera.position.copy(cockpitRig.position);camera.quaternion.copy(s.quaternion).multiply(headQuat);camera.fov=67/head.zoom;
  // Cockpit shake (src/cockpit-shake.js): engine, runway, stall buffet, gusts and rotor beat move the eye a little in its own axes.
  const jolt=cockpitShake.update(s,flight.type,canFlyNow?dt:0,settings.cockpitShake!==false);if(jolt.x||jolt.y||jolt.roll){shakeOffset.set(jolt.x,jolt.y,0).applyQuaternion(camera.quaternion);camera.position.add(shakeOffset);shakeQuat.setFromAxisAngle(shakeAxis,jolt.roll);camera.quaternion.multiply(shakeQuat);sceneDirty=true;}
 }else{
  if(view==='orbit')offset.set(Math.sin(orbitAngle)*orbitDistance,orbitHeight,Math.cos(orbitAngle)*orbitDistance).multiplyScalar(scale*(heli?1:THREE.MathUtils.clamp(1.2/camera.aspect,1,2.3)));
  else {const portraitFactor=THREE.MathUtils.clamp(1.2/camera.aspect,1,2.3);offset.set(0,(heli?6.2:8.3)*portraitFactor,(heli?19:23)*portraitFactor).multiplyScalar(scale*settings.chaseDistance);}
  offset.applyQuaternion(frame);cameraPosition.copy(s.position).add(offset);
  // Chase stays on the heading centerline; world-space lag drifts sideways in turns.
  if(view==='chase')camera.position.copy(cameraPosition);
  else camera.position.lerp(cameraPosition,initialCamera?1:1-Math.exp(-dt*4));
  if(view==='orbit'&&s.grounded)camera.position.y=Math.max(camera.position.y,world.heightAt(camera.position.x,camera.position.z)+1.3);
  target.set(0,view==='orbit'?0:-.1,view==='orbit'?0:-(heli?1.5:8)*scale*THREE.MathUtils.clamp(1.2/camera.aspect,1,2.3)).applyQuaternion(frame).add(s.position);camera.lookAt(target);camera.fov=view==='orbit'?52:53;
 }
 if(settle){
  const t=frameTime-settle.start;
  if(t>=settle.duration)settle=null;
  else{settleOffset.set(0,1,0).applyQuaternion(camera.quaternion).multiplyScalar(impulseShape(t,settle.duration)*(view==='cockpit'?settle.cockpit:settle.outside));camera.position.add(settleOffset);sceneDirty=true;
   if(view==='orbit'&&s.grounded){const floor=world.heightAt(camera.position.x,camera.position.z)+1.3;if(camera.position.y<floor){settleOffset.y+=floor-camera.position.y;camera.position.y=floor;}}}
 }
 camera.updateProjectionMatrix();initialCamera=false;
}
// The flight-path marker (src/flight-path.js): actual travel through the camera just rendered. Read-only; it never
// touches the flight model, and it is hidden rather than pinned to an edge when the path is off screen or too slow.
const flightPath=new FlightPathMarker(),flightPathMarker=$('flight-path-marker');let flightPathView={visible:false,x:0,y:0,reason:'off'},stageWidth=worldContainer.clientWidth,stageHeight=worldContainer.clientHeight;
function updateFlightPath(){
 const m=flightPathView=flightPath.update(flight.state,flight.type,camera,stageWidth,stageHeight,flightPathShown(settings)&&!activities.finished);
 if(m.visible)flightPathMarker.style.transform=`translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px)`;
 if(flightPathMarker.hidden===m.visible)flightPathMarker.hidden=!m.visible;
 if(settings.glassHud&&!menuState.open)glassHud.ladder(camera,stageWidth,stageHeight);
}
// Windsocks read the same sample the flight model uses, on the wind's own clock (frozen with the flight).
const windsockSample={};function windsockWind(){flight.sampleWind(windsockSample);windsockSample.time=flight.wind.time;return windsockSample;}
const clock=new THREE.Clock();
function tick(){
 requestAnimationFrame(tick);const dt=Math.min(clock.getDelta(),.25);frameTime+=dt;
 const canFly=!paused&&!dialog.open&&!document.hidden&&!flight.state.crashed&&!activities.finished&&!menuState.open;canFlyNow=canFly;
 if(menuState.open&&!document.hidden&&!worldMap.isOpen()&&!showroom.isOpen()&&!missionHub.isOpen()&&!welcome.isOpen()&&!whatsNew.isOpen())sceneDirty=true;
 if(canFly){
  controls.advance(performance.now()/1000,(step,inputs)=>{if(activities.beforeStep(flight.state))return;if(!systems.powered&&(autopilot.engaged||autopilot.autothrottle))autopilot.disengage('power');aerotow.sync(flight);atmosphere.apply(flight,step);stallBehaviour.apply(flight,step,settings.realisticPerformance);flight.update(step,aerotow.control(flight.state,systems.step(flight.state,flight.type,step,autopilot.command(flight,step,inputs))));activities.update(step,flight.state);altitudeReminder.update(flight.state,{finished:activities.finished});});flightMaxAlt=Math.max(flightMaxAlt,flight.state.position.y);
  recorder.record(flight.state);
  trailClock+=dt;if(trailClock>1){trailClock=0;flightTrail.push({x:flight.state.position.x,z:flight.state.position.z});if(flightTrail.length>2000)flightTrail.shift();}
 }else controls.reset(performance.now()/1000);
 if(replay.active)replay.step(dt);else updateTouchdown();aerotow.sync(flight);
 aircraft.group.position.copy(flight.state.position);aircraft.group.quaternion.copy(flight.state.quaternion);cockpit.userData.update?.(flight.state,controls.value,view==='cockpit'?{autopilot:autopilot.snapshot(flight.state),systems:systems.snapshot(),director:autopilot.director,sky:world.getTime(),wetness:WETNESS[settings.weather]??0,time:frameTime,world:cockpitWorld,nav:navRadio.snapshot(),hands:settings.pilotHands!==false}:undefined);aircraft.update(canFly?dt:flight.type.flight.rotorcraft?0:dt*.15,flight.state.throttle,{...flight.state,time:frameTime,engines:systems.dead.map(d=>!d)});nightGlow(aircraft,LIT.value);contrails.update(flight.state,flight.type,aircraft.group,canFly);
 thermalView.update(canFly?dt:0,camera,flight.type);towView.update(canFly?dt:0,menuState.open||replay.active?{phase:'off'}:aerotow,flight.state,aircraft);for(const e of aerotow.drain())if(e.reason!=='crash')toast(e.reason==='height'?'The tug waves you off: released. Glide!':'Tow rope released');
 crashFx.update(paused?0:dt,flight.state,{size:flight.type.cameraScale??1});breakup.update(paused?0:dt,flight.state,aircraft);if(breakup.active){sceneDirty=true;crashFx.follow(breakup.centre);}if(crashFx.active){sceneDirty=true;crashFx.setScale(renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360)));}
 if(canFly||sceneDirty||orbitDrag){updateGlideLights();if(canFly){tyreSmoke.downwash(flight.state,flight.type,world.heightAt,settings.quality);tyreSmoke.skim(flight.state,flight.type,world.heightAt,settings.quality);}tyreSmoke.update(flight.state.flightTime);world.update(dt,frameTime,flight.state.position,windsockWind());landingLight.update(flight.state,LIT.value,dt);bloom.setDaylight(world.getTime()?.day??1);updateCamera(dt);windscreenRain.update({on:view==='cockpit'&&settings.quality!=='low',time:frameTime,airspeed:flight.state.airspeed??flight.state.speed,wetness:WETNESS[settings.weather]??0});cloudDeck.update(camera);bloom.render(scene,camera,dt);updateFlightPath();sceneDirty=false;fpsFrames++;if(canFly)resolution.frame(dt*1000);}audio.update(showroom.sound()??{...flight.state,stalled:canFly&&flight.state.stalled,throttle:paused||activities.finished?0:flight.state.throttle,speed:paused||activities.finished?0:flight.state.speed,crashed:flight.state.crashed||paused||activities.finished},flight.gearWarning);
 if(dialogType==='appearance'&&dialog.open)paintEditor.render();
 if(frameTime-lastUi>.12){lastUi=frameTime;updateUI(frameTime);}const now=performance.now();if(now-lastFps>1500){if(canFly)$('fps-label').textContent=`${Math.round(fpsFrames/((now-lastFps)/1000))} FPS${resolution.scale<1?` · ${Math.round(resolution.scale*100)}% res`:''}`;fpsFrames=0;lastFps=now;}
}
function resize(){sceneDirty=true;placeRestore();const w=stageWidth=worldContainer.clientWidth,h=stageHeight=worldContainer.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);initialCamera=true;}
window.addEventListener('resize',resize);
window.addEventListener('beforeunload',saveFlight);
if(globalThis.ResizeObserver){const ro=new ResizeObserver(()=>{placeRightTools();placeRestore();placeRadio();});ro.observe(document.querySelector('.mission-panel'));ro.observe($('map-panel'));ro.observe(document.querySelector('.flight-stage'));const env=document.querySelector('.environment-panel');if(env)ro.observe(env);}else window.addEventListener('resize',placeRightTools);placeRightTools();
await loadingStep('Clearing for take-off',95);
// The game opens on the main menu; ?start=… and ?menu=off go straight to the flight (test and capture hooks).
// Opened before the first frame, which then draws (and compiles) only the menu's hangar set, not the world.
const menuFirst=!query.has('start')&&!query.has('mission')&&!query.has('lesson')&&query.get('menu')!=='off';
setView(view,false);applyUnits();updateAircraftLabels();updateAirportUI();updateAssist();updateUI(0);updateCamera(1);if(menuFirst){openMainMenu();if(shouldWelcome(location.search))welcome.open();else if(shouldShowWhatsNew(location.search)){markWhatsNewSeen();whatsNew.open();}}cloudDeck.update(camera);bloom.render(scene,camera);updateFlightPath();tick();
loadingStep('Ready',100);setTimeout(()=>{$('loading').classList.add('leaving');setTimeout(()=>$('loading').remove(),750);},500);
// Expose read-only diagnostic snapshots for repeatable rendering and control checks.
window.aeronaut={soaringStart,autorotationStart,lakeStart,windshearStart,addMicroburst:burst=>atmosphere.addMicroburst(burst),setThermals:on=>thermalView.setHelpers(on),getThermalView:()=>thermalView.snapshot(),getAir:()=>atmosphere.snapshot(),setAir:on=>{atmosphere.enabled=!!on;return atmosphere.enabled;},thermals:()=>atmosphere.thermalMarks(),failSystem:system=>systems.fail(system,'failure'),setFuel:fraction=>{systems.fuel=Math.max(0,Math.min(1,Number(fraction)||0));return systems.fuel;},failEngine:index=>index===undefined?systems.fail('engine','failure'):systems.configure(flight.type).failEngine(index,'failure'),engineOut:engineOutStart,getSystems:()=>systems.snapshot(),imcApproach:(id,runway)=>imcApproach(id?resolveAirport(id,runway).field:selection.field),getImc:()=>({active:cloudDeck.active,layer:cloudDeck.layer}),setImc:on=>{cloudDeck.set(on?selection.field:null);sceneDirty=true;return cloudDeck.active;},getEngine:()=>({backend:flight.backend,terrain:numerics()?'webassembly':'javascript'}),getState:()=>({...flight.state,position:flight.state.position.toArray(),quaternion:flight.state.quaternion.toArray(),windVelocity:flight.state.windVelocity.toArray(),groundVelocity:groundTrack(flight.state,flight.type),paused,view,quality:settings.quality,weather:settings.weather,wind:settings.wind}),getWind:()=>flight.windSnapshot(),getRunwayWind:()=>{const f=readoutField(selection,landing);return{advice:runwayAdvice(),readout:{field:f.id,...windReadout(flight.sampleWind(),f)}};},getWindsocks:()=>world.airports.map(a=>({id:a.id,yaw:a.windsock.rotation.y,parentYaw:a.windsock.parent.rotation.y,droop:a.windsock.rotation.z})),setWind:value=>setWind(value),getSettings:()=>structuredClone(settings),getMission:()=>landing.snapshot(),startLanding:()=>startLanding(selection.field),getCourse:()=>({...course.snapshot(),activity:activities.kind,gatesVisible:courseGates.group.visible}),startCourse,startCrosswind,startRecovery,startMission:id=>startMission(id),getCharters:()=>({day:charterState.day,jobs:charterJobs.map(j=>({id:j.id,name:j.mission.name,from:j.from,to:j.to,aircraft:j.aircraft,pay:j.pay,load:j.load.kind,flown:charterState.flown[j.id]??null}))}),getRace:()=>raceStandings&&{position:raceStandings.position,of:raceStandings.of,rows:raceStandings.rows.map(r=>({name:r.name,gates:r.gates,position:r.position,you:r.you})),visible:rivalMeshes.filter(m=>m.group.visible).length,line:$('mission-race').textContent},skipMission:seconds=>{if(missionRun.active)missionRun.elapsed=Math.max(missionRun.elapsed,seconds);return missionRun.elapsed;},getEmergency:()=>({run:missionRun.snapshot().emergency,divert:emergencyDivert,radio:{phase:atc.phase,mayday:!!atc.mayday,prompt:atc.prompt?.id??null},failures:{...systems.failures}}),getPayload:()=>({payload:payloadMonitor.payload,snapshot:payloadMonitor.snapshot(),row:payloadRowView(payloadMonitor),events:payloadMonitor.events.map(e=>e.type)}),getGhosts:()=>Object.fromEntries(Object.entries(ghosts).map(([k,g])=>[k,{score:g.score,time:g.time,aircraft:g.aircraft,samples:g.samples.length}])),setGhosts:v=>{ghosts=normalizeGhosts(v);return saveGhosts(ghosts);},getGhostStatus:()=>{const st=missionRun.ghost&&ghostStatus(missionRun.ghost,missionRun,null);return st&&{ahead:st.ahead,gap:st.gap,split:st.split,ghostNext:st.ghostNext,x:st.at.x,y:st.at.y,z:st.at.z,ended:st.at.ended,visible:!!ghostMesh?.visible,line:$('mission-ghost').title,reading:$('mission-ghost-value').textContent};},endMission:reason=>{if(!missionRun.active)return false;if(reason)missionRun.fail(reason);else{missionRun.complete();}return true;},shareResultCard:()=>shareResultCard(),getResultCard:()=>resultInfo&&{...resultInfo,route:resultInfo.route.length,marks:resultInfo.marks.length,sheet:shareSheet.open,last:shareSheet.last},getMissionRun:()=>({...missionRun.snapshot(),activity:activities.kind,markersVisible:missionMarkers.group.visible,assist:missionRun.assist}),getCareer:()=>careerView(career,missionProgress),getSchool:()=>({...schoolSummary(missionProgress),next:schoolSummary(missionProgress).next?.id??null,nextLesson:nextLesson(missionProgress)?.id??null}),standStart:(id,runway)=>standStart(id?resolveAirport(id,runway).field:selection.field),transmit:transmitRadio,setRadioAuto:v=>{atc.auto=!!v;},getRadio:()=>({...atc.snapshot(),shown:radioShown,taxiGuide:taxiGuide.group.visible,guideStuds:taxiGuide.group.children.length,guideFirst:taxiGuide.group.children[0]?.position.toArray()??null,traffic:aiTraffic().map(t=>({name:t.name,phase:t.phase,runway:t.runway,distance:Math.round(Math.hypot(t.x-flight.state.position.x,t.z-flight.state.position.z))}))}),getDaily:()=>({...dailyView(dailyRecords,daily.key),mission:daily.mission.id,running:dailyRunning}),startDaily,missions:()=>MISSIONS.map(m=>({id:m.id,name:m.name,kind:m.kind,aircraft:m.aircraft.recommended})),getRecovery:()=>({...recovery.snapshot(),activity:activities.kind}),getPractice:()=>({...practice.snapshot(),activity:activities.kind,live:flight.windSnapshot()}),cancelActivity:()=>cancelLanding(true),getRendererInfo:()=>({...renderer.info.render}),getPaintResources:()=>({geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs.length,materials:(()=>{const m=new Set();aircraft.group.traverse(o=>{for(const v of Array.isArray(o.material)?o.material:o.material?[o.material]:[])m.add(v.uuid);});return [...m];})()}),getAircraftTheme:()=>({id:flight.type.id,...aircraft.paint.theme,roles:[...aircraft.paint.roles],colorsByRole:Object.fromEntries(aircraft.paint.roles.map(r=>[r,aircraft.paint.materials[r].map(m=>({color:m.color.toArray(),vertexColors:m.vertexColors}))]))}),getGlideLights:()=>({...glideLights.indication,field:glideLights.field?.id??null,runway:glideLights.field?.runway??null}),getFlightPath:()=>({...flightPathView,enabled:settings.showFlightPath}),getHeadingSelect:()=>({selected:flight.state.selectedHeading,active:flight.state.autopilot&&flight.state.headingHold,autopilot:flight.state.autopilot,recovering:flight.recovering,heading:flight.state.heading*180/Math.PI,open:!headingSelect.hidden}),getAltitudeReminder:()=>({...altitudeReminder.snapshot(),open:altitudeControls.isOpen(),notice:altitudeReminderNotice(altitudeReminder.snapshot())}),getTerrainAlert:()=>({...terrainView,samples:terrainAlert.samples,probes:terrainAlert.probes}),getWindscreenRain:()=>({active:windscreenRain.active}),getContrails:()=>({active:contrails.active,vapour:contrails.vapour}),getTouchdown:()=>({last:lastTouchdown&&{...lastTouchdown},smoke:tyreSmoke.active,smokeLook:tyreSmoke.look,downwash:tyreSmoke.downwashStrength,skim:tyreSmoke.skimStrength,settling:!!settle,offset:settleOffset.length(),reducedMotion:!!reducedMotion?.matches,audio:audio.context?.state??'locked',soundOn:audio.enabled}),reset:restart,setPaused,setWeather:value=>setWeather(value,false),place:(x,y,z,heading=0,speed=70)=>{cancelLanding(false);restart(false);const s=flight.runwayStart(x,y,z,heading);s.position.set(x,y,z);Object.assign(s,{grounded:false,gearDown:false,speed,throttle:.6,rotorSpeed:flight.type.flight.rotorcraft?1:0});s.velocity.set(Math.sin(heading)*speed,0,-Math.cos(heading)*speed);flight.setQuaternion();flight.syncAirspeed();trailOrigin.copy(s.position);initialCamera=true;sceneDirty=true;setPaused(true);}, setQuality,setTime:h=>setTime(h,false),getExposure:()=>bloom.exposure,getTime:()=>({...world.getTime(),sun:undefined,moon:undefined,setting:settings.time}),setAircraft,runwayStart:(id,runway)=>runwayStart(id?resolveAirport(id,runway).field:selection.field),approachStart:(id,runway)=>approachStart(id?resolveAirport(id,runway).field:selection.field),airports:()=>world.airports.map(({position,windsock,...field})=>field),getAirport:airportState,getNavigation:()=>{const n=navReadout();return{destination:navigationDestination(airportState()),bearing:n.bearing===null?null:Number(n.bearingText),distance:n.distance,track:n.track,trackText:n.trackText,groundSpeed:n.groundSpeed,groundSpeedText:n.groundSpeedText,closingSpeed:n.closingSpeed,eteSeconds:n.eteSeconds,ete:n.ete,eteState:n.eteState,eteReason:n.eteReason,framing:{...miniFraming},scale:miniMap.scale?.label,pendingTiles:miniMap.pending,drawMs:mapDrawMs};},setMapFraming:(framing,zoom)=>setMapFraming({framing,...(zoom===undefined?{}:{zoom})}),selectAirport:(id,runway)=>selection.select(id,runway),getNavRadio:()=>navRadio.snapshot(),tuneNav:ident=>{navRadio.tune(NAVAIDS.find(n=>n.ident===ident)??null);return navRadio.snapshot();},cycleNav:()=>{navRadio.cycle();return navRadio.snapshot();},getAircraft:()=>({id:flight.type.id,name:flight.type.name,gearPosition:aircraft.gearPosition,surfaces:aircraft.surfaces,afterburner:aircraft.afterburner,spoilers:aircraft.spoilers??null,reversers:aircraft.reversers??null})};
if(query.get('start')==='runway')runwayStart();else if(query.get('start')==='lake')lakeStart();else if(query.get('start')==='approach')approachStart();else if(query.get('start')==='imc')imcApproach();else if(query.get('start')==='soaring')soaringStart();else if(query.get('start')==='autorotation')autorotationStart();else if(query.get('start')==='windshear')windshearStart();else if(query.get('start')==='engine-out')engineOutStart(query.get('engine'));else if(query.get('start')==='stand')standStart();
if(query.has('mission')&&missionById(query.get('mission'))){if(!catalogAvailability(missionById(query.get('mission')),flight.type).available)setAircraft(missionById(query.get('mission')).aircraft.recommended);startMission(query.get('mission'));}
if(query.has('daily'))startDaily();
if(query.has('lesson')){const l=LESSONS.find(m=>String(m.lesson)===query.get('lesson'));if(l)startMission(l.id);}
if(menuFirst)openMainMenu();
// The frame-time probe (src/perf-probe.js; ?probe runs it after loading): three fixed views timed on this machine's
// GPU, and what each part of the world costs in them, in a panel; resolves to the numbers.
let probing=null;
function probe(){
 if(probing)return probing;
 probeStyles();const status=document.createElement('div');status.className='probe-status';status.textContent='Measuring…';document.body.append(status);
 if(welcome.isOpen())welcome.close();if(menuState.open)closeMainMenu();world.finish();resolution.setBase(qualityRatio(settings.quality),settings.quality);
 const drawn=()=>renderer.info.render.frame;
 const settle=async()=>{for(let k=0;k<3;k++){const f=drawn();sceneDirty=true;for(let i=0;i<600&&drawn()===f;i++)await new Promise(r=>requestAnimationFrame(r));if(k===1)world.finish();}};
 probing=runProbe({renderer,scene,camera,quality:settings.quality,place:(x,y,z,h)=>window.aeronaut.place(x,y,z,h),settle,
  extra:()=>[['Airfields',world.airports.map(f=>f.group).filter(Boolean)],['Aircraft',[aircraft.group]]],onProgress:t=>{status.textContent=`Measuring · ${t}`;}})
  .then(result=>{status.remove();document.body.append(probePanel(result));console.info('Aeronaut probe',JSON.stringify(result));probing=null;return result;},
   error=>{status.textContent=`Probe failed: ${error.message}`;probing=null;throw error;});
 return probing;
}
window.aeronaut.probe=probe;
// The flight probe: the world's own work per frame along a fixed route over new ground (nothing drawn).
async function probeFlight(){
 probeStyles();const status=document.createElement('div');status.className='probe-status';status.textContent='Flying the probe route…';document.body.append(status);
 if(welcome.isOpen())welcome.close();if(menuState.open)closeMainMenu();world.finish();
 const [x,,z]=FLIGHT_ROUTE.from,y=Math.max(FLIGHT_ROUTE.from[1],world.heightAt(x,z)+FLIGHT_ROUTE.above);window.aeronaut.place(x,y,z,FLIGHT_ROUTE.heading);world.update(1/60,1000,new THREE.Vector3(x,y,z));world.finish();
 const result=await runFlightProbe({update:(dt,t,p)=>world.update(dt,t,p),ground:world.heightAt,Vector3:THREE.Vector3,onProgress:t=>{status.textContent=`Flying the probe route · ${t}`;}});
 status.remove();document.body.append(flightPanel(result));console.info('Aeronaut flight probe',JSON.stringify({route:result.route,stats:result.stats}));return result;
}
window.aeronaut.probeFlight=probeFlight;
if(query.get('probe')==='flight')setTimeout(()=>probeFlight().catch(()=>{}),1500);else if(query.has('probe'))setTimeout(()=>probe().catch(()=>{}),1500);
// Under the menu the rest of the world is built a piece a frame (world.finish); a flight straight from the URL needs it all now.
if(!menuState.open)world.finish();
Object.assign(window.aeronaut,{whatsNew:{open:()=>{if(!menuState.open)openMainMenu();whatsNew.open();return whatsNew.isOpen();},isOpen:()=>whatsNew.isOpen()},hudTour:{open:()=>hudTour.open(),step:n=>hudTour.step(n),isOpen:()=>hudTour.isOpen()},welcome:{open:()=>{if(!menuState.open)openMainMenu();welcome.open();return welcome.isOpen();},isOpen:()=>welcome.isOpen()},missionHub:{open:f=>{if(!menuState.open)openMainMenu();missionHub.open(f);return missionHub.isOpen();},close:()=>missionHub.close(),select:id=>missionHub.select(id),filter:f=>missionHub.filter(f),search:q=>missionHub.search(q),sort:k=>missionHub.sort(k),view3d:on=>missionHub.view3d(on),view:()=>missionHub.view()},showroom:{open:id=>{if(menuState.open)showroom.open(id);return showroom.isOpen();},select:id=>showroom.select(id),stop:id=>showroom.stop(id),tab:t=>showroom.tab(t),hear:()=>showroom.hear(),compare:id=>showroom.compare(id),buy:id=>showroom.buy(id),close:()=>showroom.close(),photographed:()=>showroom.photographed()},replay:{open:openReplay,close:()=>replay.close(),active:()=>replay.active,camera:id=>replay.setCamera(id),seek:t=>replay.seek(t),play:on=>replay.setPlaying(on),duration:()=>recorder.duration,time:()=>replay.time},openWorldMap:()=>{if(menuState.open)worldMap.open();return worldMap.isOpen();},worldMap:()=>worldMap.isOpen()&&{view:worldMap.view()},selectOnMap:(id,runway)=>worldMap.select(id,runway),dropOnMap:(x,z,heading)=>worldMap.dropAt(x,z,heading),missionOnMap:id=>worldMap.showMission(id),mapLayer:(name,on)=>worldMap.layer(name,on),mapMode:()=>worldMap.mode(),openMenu:openMainMenu,closeMenu:closeMainMenu,menuOpen:()=>menuState.open,menuShot:i=>{if(i!==undefined){menuState.shot=i;menuState.shotStart=frameTime;sceneDirty=true;}return MENU_SHOTS[menuState.shot].id;}});
$('pause-menu').onclick=()=>openMainMenu();document.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();openMainMenu();});
