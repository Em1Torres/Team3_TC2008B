/*
 * Drawing multiple objects to represent the agents from the Python server
 * Using the custom Object3D class.
 *
 * The scene shows colored cubes.
 *
 * Requires running the server from the TC2008B repo:
 * TC2008B/BaseProject/Backend/agents_server.py
 *
 * Gilberto Echeverria
 * 2026-09-04
 */


'use strict';

import * as twgl from 'twgl-base.js';
import GUI from 'lil-gui';
import { M4, V3, type Mat4, type Vec3 } from '../libs/3d-lib.ts';
import { Scene } from '../libs/scene_multi_shader.js';
import { randomColor } from '../libs/color.ts';
import { Object3DProgram } from '../libs/object3d_multi_shader.ts';
import { Camera3D } from '../libs/camera3d.ts';
import { cubeFaceColors } from '../libs/shapes.ts';
import { ObjLoader, type ObjArrays } from '../libs/obj_loader.ts';

// import lighting
import { Light3D } from '../libs/light3d.ts';

// Functions and arrays for the communication with the API
import { agentClock, agents, obstacles, destinations, roads, trafficLights, initAgentsModel,
         update, getAgents, getObstacles, getDestinations, getTrafficLights, getRoads } 
         from '../libs/api_connection.js';

// Define the shader code, using GLSL 3.00
import vsPhongObjGLSL from '../assets/shaders/vs_phong_texture.glsl?raw';
import fsPhongObjGLSL from '../assets/shaders/fs_phong_texture.glsl?raw';

// Read the whole input file as a string
// https://vitejs.dev/guide/assets.html#importing-asset-as-string
// Files import
// import cubeString from './../assets/models/cube_normals.obj?raw';
// import teddyString from './../assets/models/teddy_normals_uv.obj?raw';
// import triceString from './../assets/models/triceratops_normals_uv.obj?raw';
// import teapotString from './../assets/models/utah_teapot_uv.obj?raw';
// import wheelString from './../assets/models/wheel.obj?raw';
// import venusString from './../assets/models/venus_normals_uv.obj?raw';
// import horseString from './../assets/models/horse_normals_uv.obj?raw';
// import sphereSmoothString from '../assets/models/sphere_smooth.obj?raw';

import buildingMtl from './../assets/objs/Building/triBuilding.mtl?raw';  // check the exact file name
import carMtl from './../assets/objs//car/CarTri.mtl?raw';
import arrowMtl from './../assets/objs/destinations/destination.mtl?raw';
import roadMtl from './../assets/objs/roads/roads.mtl?raw';
import trafficLightMtl from './../assets/objs/trafficLights/Traffic_light.mtl?raw';
import skyBoxMtl from './../assets/objs/skybox/skybox.mtl?raw';

import carString from './../assets/objs/car/CarTri.obj?raw';
import buildingString from './../assets/objs/Building/triBuilding.obj?raw';
import arrowString from './../assets/objs/destinations/destination.obj?raw';
import roadString from './../assets/objs/roads/roads.obj?raw';
import trafficLightString from './../assets/objs/trafficLights/Traffic_light.obj?raw';
import skyBoxString from './../assets/objs/skybox/skybox.obj?raw';

import skyboxTexture from './../assets/objs/skybox/skybox.png';
// Function made with Claude
// Basically helps us fit the objects to the cell size, so they don't overlap with each other
// instead of hardcoding the scale and translation matrices in the prepareObject function for each agent
// which takes a lot of time to do and figure the best sizes and positioning for each object
function fitToCell(arrays: ObjArrays, size = 1.0, margin = 0.9): number { // The idea is to normalize the model's vertices so every Obj can be fitted into a cell
    const p = arrays.a_position.data;                                       
    const min = [Infinity, Infinity, Infinity];                             
    const max = [-Infinity, -Infinity, -Infinity];                          

    for (let i = 0; i < p.length; i += 3) {
        for (let k = 0; k < 3; k++) {
            min[k] = Math.min(min[k], p[i + k]);  // Loops over all vertices and finds the min and max for each axis
            max[k] = Math.max(max[k], p[i + k]);
        }
    }
    const width = max[0] - min[0];
    const depth = max[2] - min[2];
    const s = (size * margin) / Math.max(width, depth);
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;

    for (let i = 0; i < p.length; i += 3) {
        p[i]     = (p[i]     - cx)     * s;  // for each vertex, we subtract the center 
        p[i + 1] = (p[i + 1] - min[1]) * s; // in x and z, and scale it by s. Also substract y to base sit at y=0
        p[i + 2] = (p[i + 2] - cz)     * s;
    }
    console.log('fitted size:', width * s, (max[1] - min[1]) * s, depth * s);
    return (max[1] - min[1]) * s;
}

class APIConnectionScene extends Scene {

    // Variable for the scene settings
    settings = {
        // Speed in degrees
        rotationSpeed: {
            x: 10,
            y: 10,
            z: 10,
        },
        updateDelay: 1000,
    };

    // Dictionary to load OBJ for agents
    objStrings = {
        'car': carString,
        'building': buildingString,
        'arrow': arrowString,
        'road': roadString,
        'trafficLight': trafficLightString,
        'skyBox': skyBoxString,
    };

    // Duration of the animation in milliseconds
    camera: Camera3D;
    sun: Light3D[] = [];
    object: Object3DProgram;
    elapsed: number = 0;
    textures: Record<string, WebGLTexture> = {};
    updating: boolean = false;
    skyHeight: number = 0;

    constructor(gl: WebGL2RenderingContext) {
        super(gl, {
            color: {vs: vsPhongObjGLSL, fs: fsPhongObjGLSL},
        });

        // Configure the camera for this scene
        this.camera = new Camera3D(
            0,              // ID
            10,             // Distance to target
            4,              // Azimut
            0.8,              // Elevation
            [0, 0, 10],
            [0, 0, 0]);
        // Place the camera in a different position, where it can view the scene
        this.camera.panOffset = [0, 8, 0];
        // Make the camera respond to keyboard events
        this.camera.setupControls();

        // Set sun(light)
        
        this.addLight('sun', new Light3D(
            0,
            [18, 40, 18],
            [0.35, 0.35, 0.35, 1.0],
            [0.9, 0.9, 0.85, 1.0],
            [1.0, 1.0, 1.0, 1.0],
        ));


        // Set objs
        const buildingLoader = new ObjLoader();
        const carLoader = new ObjLoader();
        const arrowLoader = new ObjLoader();
        const roadLoader = new ObjLoader();
        const trafficLightLoader = new ObjLoader();
        buildingLoader.loadMtl(buildingMtl);
        carLoader.loadMtl(carMtl);
        arrowLoader.loadMtl(arrowMtl);
        roadLoader.loadMtl(roadMtl);
        trafficLightLoader.loadMtl(trafficLightMtl);

        const buildingArrays = buildingLoader.loadObj(this.objStrings['building']);
        fitToCell(buildingArrays, 1.0, 0.95);     
        this.addObject('building', 'color', buildingArrays, randomColor());

        const carArrays = carLoader.loadObj(this.objStrings['car']);
        fitToCell(carArrays, 1.5, 0.5);            
        this.addObject('car', 'color', carArrays, randomColor());

        const arrowArrays = arrowLoader.loadObj(this.objStrings['arrow']);
        fitToCell(arrowArrays, 0.60, 1);          
        this.addObject('destination', 'color', arrowArrays, randomColor());

        const roadArrays = roadLoader.loadObj(this.objStrings['road']);
        fitToCell(roadArrays, 1.3, 1);         
        this.addObject('road', 'color', roadArrays, randomColor());

        const trafficLightArrays = trafficLightLoader.loadObj(this.objStrings['trafficLight']);
        fitToCell(trafficLightArrays, 0.5, 1);
        this.addObject('trafficLight', 'color', trafficLightArrays, randomColor());

        const skyLoader = new ObjLoader();   // This part of the code claude helped to implement the skybox
        skyLoader.loadMtl(skyBoxMtl);        // although this part is the same for the other objects, it is important to note that it is later used in its own render method
        const skyArrays = skyLoader.loadObj(skyBoxString);
        this.skyHeight = fitToCell(skyArrays, 100, 1);   
        this.addObject('skybox', 'color', skyArrays, [1, 1, 1, 1]);
        
        
        const white = twgl.createTexture(gl, { src: [255, 255, 255, 255], min: gl.NEAREST, mag: gl.NEAREST });
        this.textures['building'] = white;
        this.textures['car'] = white;
        this.textures['arrow'] = white;
        this.textures['road'] = white;
        this.textures['trafficLight'] = white;
        this.textures['skybox'] = twgl.createTexture(gl, {
            src: skyboxTexture,   // textures loaded with .png from the professor's repository tc2008b
            wrap: gl.CLAMP_TO_EDGE,
        });

    }

    prepareObject(object: Object3DProgram, viewProjectionMatrix: Mat4, meshName: string, direction?: string, time?: number): void {
        // Get the WebGL context and program info

        // Prepare the vector for translation and scale

        
        let v3_tra: Vec3;
        if(time !== undefined){
            v3_tra = V3.add(V3.scale(V3.subtract(object.posArray, object.oldPosArray), time), object.oldPosArray);  // Suposedly method to make cars move smootly
        }    
        else{
            v3_tra= object.posArray;
        }
        // v3_tra= object.posArray;
        const v3_sca: Vec3 = object.scaArray;

        // if (meshName === 'building') {
        //     V3.scale(v3_sca, 0.075, v3_sca);
        //     let v = new Float32Array([0, 2.5, 0]);
        //     V3.subtract(v3_tra, v, v3_tra);
        // }

        // Create the individual transform matrices
        const scaMat: Mat4 = M4.scale(v3_sca);
        const rotXMat: Mat4 = M4.rotationX(object.transforms.rr.x);
        let rotYMat: Mat4 = M4.rotationY(object.transforms.rr.y);;
        
        if (meshName === "road"){
            if (direction && direction == "Up" || direction == "Down") {
                let angleDeg: number = 90;
                let angleRad: number = angleDeg * (Math.PI / 180);
                rotYMat= M4.rotationY(object.transforms.rr.y+angleRad);
            }
        }
        else if (meshName === "trafficLight"){
            if (direction && direction == "vertical") {
                let angleDeg: number = 180;
                let angleRad: number = angleDeg * (Math.PI / 180);
                rotYMat= M4.rotationY(object.transforms.rr.y+angleRad);
            }
        }
        else if (meshName === "car"){
            if (direction && direction == "Down") {
                let angleDeg: number = 180;
                let angleRad: number = angleDeg * (Math.PI / 180);
                rotYMat= M4.rotationY(object.transforms.rr.y+angleRad);
            }
            else if (direction && direction == "Left") {
                let angleDeg: number = 270;
                let angleRad: number = angleDeg * (Math.PI / 180);
                rotYMat= M4.rotationY(object.transforms.rr.y+angleRad);
            }
            else if (direction && direction == "Right") {
                let angleDeg: number = 90;
                let angleRad: number = angleDeg * (Math.PI / 180);
                rotYMat= M4.rotationY(object.transforms.rr.y+angleRad);
            }
        }
        const rotZMat: Mat4 = M4.rotationZ(object.transforms.rr.z);
        const traMat: Mat4 = M4.translation(v3_tra);

        // Create the composite matrix with all transformations
        let transforms: Mat4 = M4.identity();
        transforms = M4.multiply(scaMat, transforms);
        transforms = M4.multiply(rotXMat, transforms);
        transforms = M4.multiply(rotYMat, transforms);
        transforms = M4.multiply(rotZMat, transforms);
        transforms = M4.multiply(traMat, transforms);

        // Apply the projection to the final matrix for the
        // World-View-Projection
        const wvpMat: Mat4 = M4.multiply(viewProjectionMatrix, transforms);

        // The matrix to be used for normal transformations
        const normalMat = M4.transpose(M4.inverse(transforms));

        const textured = false;   // change to true once you load the building texture
        const uniforms = {
            u_world: transforms,
            u_worldViewProjection: wvpMat,
            u_worldInverseTransform: normalMat,
            u_texture: this.textures[meshName],
            u_useTexture: textured ? 1.0 : 0.0,
            u_tint: object.color,
           u_tintAmount: meshName === 'car' ? 0.5 : meshName === 'trafficLight' ? 1.0 : meshName === 'building' ? 0.4 : 0.0,
            // Phong lighting parameters
            u_specularColor: [0.3, 0.3, 0.3, 1.0],
            u_shininess: meshName === 'car' ? 80.0 : 10.0,
        };
        this.drawObject(meshName, uniforms);
    }

    // Function to do the actual display of the scene
    async render(deltaTime: number): Promise<number> {
        const { gl } = this;

        // Clear the canvas
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        // Tell webgl to cull faces
        gl.enable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);

        const sun = this.getLight('sun');

        // Scene uniforms
        const globalUniforms = {
            u_viewWorldPosition: this.camera.posArray,
            u_lightWorldPosition: sun.posArray,
            u_ambientLight: sun.ambient,
            u_diffuseLight: sun.diffuse,
            u_specularLight: sun.specular,
        }
        // Set the global uniforms for all the programs used
        for (const [_name, program] of this.programs) {
            gl.useProgram(program.program);
            twgl.setUniforms(program, globalUniforms);
        }

        // Check for camera keys and update the camera position
        this.camera.checkKeys();
        const viewProjectionMatrix = this.camera.setupViewProjection(gl);

        this.renderSkybox(viewProjectionMatrix);
        this.renderObstacles(viewProjectionMatrix, deltaTime);
        this.renderAgents(viewProjectionMatrix, deltaTime);
        this.renderDestinations(viewProjectionMatrix, deltaTime);
        this.renderTrafficLights(viewProjectionMatrix, deltaTime);
        this.renderRoads(viewProjectionMatrix, deltaTime);
        
        //rende the traffic lights

        // Update the scene after the elapsed duration
        if (!this.updating && performance.now() - agentClock.last >= this.settings.updateDelay) {  // Claude helped us to compute time before updating the agents, so they don't teleport from one cell to another, but move smoothly
            this.updating = true;
            await update(this, 'car');
            this.updating = false;
        }

        return 0;
    }
    renderSkybox(viewProjectionMatrix: Mat4): void {  // Method by Claude to help us render the skybox
        const { gl } = this;
        const pos = this.camera.posArray;
        const transforms: Mat4 = M4.translation(
            new Float32Array([pos[0], pos[1] - this.skyHeight / 2, pos[2]]));  

        gl.disable(gl.DEPTH_TEST);   // sky is drawn first, everything paints over it
        gl.disable(gl.CULL_FACE);    // we're inside the box
        this.drawObject('skybox', {
            u_world: transforms,
            u_worldViewProjection: M4.multiply(viewProjectionMatrix, transforms), // Pass uniforms so it draws the skybox first and then the other agents
            u_worldInverseTransform: M4.transpose(M4.inverse(transforms)),
            u_texture: this.textures['skybox'],
            u_useTexture: 1.0,
            u_tint: [1, 1, 1, 1],
            u_tintAmount: 0.0,
            u_specularColor: [0, 0, 0, 1],
            u_shininess: 1.0,
        });
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
    }

    renderObstacles(viewProjectionMatrix: Mat4,deltaTime: number): void {
        for (const object of obstacles) {
            this.prepareObject(object, viewProjectionMatrix,'building');
        }

    }

    renderDestinations(viewProjectionMatrix: Mat4,deltaTime: number): void {
        for (const object of destinations) {
            this.prepareObject(object, viewProjectionMatrix,'destination');
        }
        
    }

    renderAgents(viewProjectionMatrix: Mat4,deltaTime: number): void {
        let time = Math.min((performance.now() - agentClock.last) / this.settings.updateDelay, 1);  // Claude helped us implement this to make the cars move smoothly 
        // instead of teleporting from one cell to another, by interpolating their positions 
        // we were using deltaTime in miliseconds, instead of seconds so it wasn't working
        for (const object of agents) {
            
            this.prepareObject(object[0], viewProjectionMatrix,'car', object[1], time);
        }

    }

    renderTrafficLights(viewProjectionMatrix: Mat4, deltaTime: number): void {
        for (const object of trafficLights) {
            this.prepareObject(object[0], viewProjectionMatrix, 'trafficLight', object[1]);
        }
    }
    renderRoads(viewProjectionMatrix: Mat4, deltaTime: number): void {
        for (const object of roads) {
            this.prepareObject(object[0], viewProjectionMatrix, 'road', object[1]);
        }
    }

    // Setup UI controls to transform the object
    setupUI() {
        const gui = new GUI();

        const animFolder = gui.addFolder('Animation:')

        animFolder.add( this.settings, 'updateDelay', 0, 2000)
    }
}

/*
 * Main function to initialize the WebGL context, create the scene, and set up the UI.
 */
async function main(): Promise<number> {
    const canvas = document.querySelector('canvas');
    if (!canvas) {
        throw new Error('No canvas element found in the document');
    }

    const gl = canvas.getContext('webgl2');
    if (!gl) {
        throw new Error('WebGL2 is not supported by this browser');
    }

    const scene = new APIConnectionScene(gl);

    // Initialize the agents model
    await initAgentsModel();

    // Get the agents and obstacles
    await getAgents(scene, 'car');
    await getObstacles(scene, 'building');
    await getDestinations(scene, 'destination');
    await getTrafficLights(scene, 'trafficLight');
    await getRoads(scene, 'road');
    scene.setupUI();
    scene.draw(0);

    return 0;
}

main()
