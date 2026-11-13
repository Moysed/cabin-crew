// STUB: proves the page builds, three.js loads and the rules core can be imported from next door.
// The real game screen replaces this file.
import * as THREE from 'three';
import { createLocalClient } from '../../cabin-crew-core/src/local-client.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
app.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#14161a');
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 100);
camera.position.set(0, 1.6, 3);
scene.add(new THREE.HemisphereLight('#ffffff', '#444444', 2));
const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: '#8fbbe3' }));
box.position.y = 1.2;
scene.add(box);

const client = createLocalClient();
client.on('state', (s) => { document.title = `Cabin Crew: ${s.phase}`; });
window.game = { client };

renderer.setAnimationLoop(() => { box.rotation.y += 0.01; renderer.render(scene, camera); });
