/*
 * Functions to connect to an external API to get the coordinates of agents
 *
 * Gilberto Echeverria
 * 2026-09-04
 */


'use strict';

import { randomColor } from '../libs/color.ts';
import { Object3DProgram } from './object3d_multi_shader';
import { Scene } from '../libs/scene_multi_shader.js';

// Define the agent server URI
const agent_server_uri = "http://localhost:8585/";

// Initialize arrays to store agents and obstacles
export const agents: Object3DProgram[][] = [];
export const obstacles: Object3DProgram[] = [];
export const destinations: Object3DProgram[] = [];
export const roads: Object3DProgram[][] = [];
export const trafficLights: Object3DProgram[][] = [];

// Define a clock to track the last time the agent positions were updated
export const agentClock = { last: performance.now() };

const GREEN: [number, number, number, number] = [0.0, 1.0, 0.0, 1.0];
const RED:   [number, number, number, number] = [1.0, 0.0, 0.0, 1.0];

// Define the data object to send to the server
const initData = {
    NAgents: 1,
    width: 5,
    height: 5
};

export const stats = {
    generated: 0,
    arrived: 0,
    onScreen: 0,
    running: true,
};

// Claude helped here to add the data to the front end
function setText(id: string, value: string | number) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
}
/* FUNCTIONS FOR THE INTERACTION WITH THE MESA SERVER */

/*
 * Initializes the agents model by sending a POST request to the agent server.
 */
export async function initAgentsModel() {
    try {
        // Send a POST request to the agent server to initialize the model
        let response = await fetch(agent_server_uri + "init", {
            method: 'POST',
            headers: { 'Content-Type':'application/json' },
            body: JSON.stringify(initData)
        });

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON and log the message
            let result = await response.json();
            console.log(result.message);
            stats.running = true;
            await getStats();
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Retrieves the current positions of all agents from the agent server.
 */
export async function getAgents(
    scene: Scene,
    name: string,
) {
    try {
        let response = await fetch(agent_server_uri + "getAgents");

        if (response.ok) {
            let result = await response.json();
            
            const activeIds = new Set(result.positions.map((a: { id: string }) => a.id));

            for (let i = agents.length - 1; i >= 0; i--) {
                if (!activeIds.has(agents[i][0].id)) {
                    agents[i][0].setPosition(0, -100, 0);
                    agents.splice(i, 1);
                }
            }

            for (const agent of result.positions) {
                const current_agent = agents.find((object3d) => object3d[0].id == agent.id);

                if (current_agent != undefined) {
                    current_agent[0].oldPosArray = current_agent[0].posArray;
                    current_agent[0].setPosition(agent.x, agent.y, agent.z);
                    current_agent[1] = agent.direction;
                } else {
                    const newAgent = scene.duplicateObject(name + agent.id, name, randomColor());
                    newAgent.id = agent.id;
                    newAgent.setPosition(agent.x, agent.y, agent.z);
                    newAgent['oldPosArray'] = newAgent.posArray;
                    agents.push([newAgent, agent.direction]);
                }
            }
            agentClock.last = performance.now();
        }
    } catch (error) {
        console.log(error);
    }
}

/*
 * Retrieves the current positions of all obstacles from the agent server.
 */
export async function getObstacles(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the obstacle positions
        let response = await fetch(agent_server_uri + "getObstacles");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            // Create new obstacles and add them to the obstacles array
            for (const obstacle of result.positions) {
                const newObstacle = scene.duplicateObject(name + obstacle.id, name, randomColor());
                newObstacle.id = obstacle.id;
                newObstacle.setPosition(obstacle.x, obstacle.y, obstacle.z);
                obstacles.push(newObstacle);
            }
            // Log the obstacles array
            //console.log("Obstacles:", obstacles);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

export async function getDestinations(scene: Scene, name: string){
    try{
        let response = await fetch(agent_server_uri+"getDestinations");
        if(response.ok){
            let result=await response.json();
            for(const destination of result.positions){
                const newDestination = scene.duplicateObject(name+destination.id, name, randomColor());
                newDestination.id = destination.id;
                newDestination.setPosition(destination.x, destination.y, destination.z);
                destinations.push(newDestination);
            }
        }
    }
    catch(error){
        console.log(error);
    }
}

export async function getTrafficLights(scene: Scene, name: string) {
    try {
        let response = await fetch(agent_server_uri + "getTrafficLights");
        if (response.ok) {
            let result = await response.json();

            for (const light of result.positions) {
                const color = light.state ? GREEN : RED;
                const existing = trafficLights.find((o) => o[0].id == light.id);

                if (existing == undefined) {
                    const newLight = scene.duplicateObject(name + light.id, name, color);
                    newLight.id = light.id;
                    newLight.setPosition(light.x, light.y, light.z);
                    trafficLights.push([newLight, light.direction]);
                } else {
                    existing[0].color = color;
                }
            }
        }
    } catch (error) {
        console.log(error);
    }
}

export async function getRoads(scene: Scene, name: string) {
    try {
        let response = await fetch(agent_server_uri + "getRoads");
        if (response.ok) {
            let result = await response.json();

            for (const road of result.positions) {
                const newRoad = scene.duplicateObject(name + road.id, name, randomColor());
                newRoad.id = road.id;
                newRoad.setPosition(road.x, road.y, road.z);
                roads.push([newRoad,road.direction]);
            }
        }
    } catch (error) {
        console.log(error);
    }
}

export async function getStats() {
    try {
        const response = await fetch(agent_server_uri + "getStats");
        if (response.ok) {
            const result = await response.json();
            stats.generated = result.carsGenerated;
            stats.arrived = result.carsArrived;
            stats.onScreen = result.carsOnScreen;
            stats.running = result.running;
            
            // Again, Claude helped here to add the data to the front end
            setText("stat-generated", stats.generated);
            setText("stat-arrived", stats.arrived);
            setText("stat-onscreen", stats.onScreen);
            setText("stat-status", stats.running ? "" : "Simulation stopped (no car can move)");
        }
    } catch (error) {
        console.log(error);
    }
}

/*
 * Updates the agent positions by sending a request to the agent server.
 */
export async function update(
    scene: Scene, 
    name: string) 
    {
    if (!stats.running) return;   // simulation has shut down

    try {
        let response = await fetch(agent_server_uri + "update");

        if (response.ok) {
            await getAgents(scene, name);
            await getTrafficLights(scene, 'trafficLight');
            await getStats();
        }
    } catch (error) {
        console.log(error);
    }
}
