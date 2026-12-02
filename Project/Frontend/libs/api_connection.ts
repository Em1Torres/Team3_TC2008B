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
export const agents: Object3DProgram[] = [];
export const obstacles: Object3DProgram[] = [];
export const destinations: Object3DProgram[] = [];
export const roads: Object3DProgram[][] = [];
export const trafficLights: Object3DProgram[] = [];

const GREEN: [number, number, number, number] = [0.0, 1.0, 0.0, 1.0];
const RED:   [number, number, number, number] = [1.0, 0.0, 0.0, 1.0];

// Define the data object to send to the server
const initData = {
    NAgents: 4,
    width: 5,
    height: 5
};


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
        // Send a GET request to the agent server to retrieve the agent positions
        let response = await fetch(agent_server_uri + "getAgents");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            // Log the agent positions
            //console.log("getAgents positions: ", result.positions)

            // Check if the agents array is empty
            if (agents.length == 0) {
                // Create new agents and add them to the agents array
                for (const agent of result.positions) {
                    const newAgent = scene.duplicateObject(name + agent.id, name, randomColor());
                    newAgent.id = agent.id;
                    newAgent.setPosition(agent.x, agent.y, agent.z);
                    // Store the initial position
                    newAgent['oldPosArray'] = newAgent.posArray;
                    agents.push(newAgent);
                }
                // Log the agents array
                //console.log("Agents:", agents);

            } else {
                // Update the positions of existing agents
                for (const agent of result.positions) {
                    const current_agent = agents.find((object3d) => object3d.id == agent.id);

                    // Check if the agent exists in the agents array
                    if(current_agent != undefined){
                        // Update the agent's position
                        current_agent.oldPosArray = current_agent.posArray;
                        current_agent.setPosition(agent.x, agent.y, agent.z);
                    }

                    //console.log("OLD: ", current_agent.oldPosArray,
                    //            " NEW: ", current_agent.posArray);
                }
            }
        }

    } catch (error) {
        // Log any errors that occur during the request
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
                const existing = trafficLights.find((o) => o.id == light.id);

                if (existing == undefined) {
                    const newLight = scene.duplicateObject(name + light.id, name, color);
                    newLight.id = light.id;
                    newLight.setPosition(light.x, light.y, light.z);
                    trafficLights.push(newLight);
                } else {
                    existing.color = color;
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

/*
 * Updates the agent positions by sending a request to the agent server.
 */
export async function update(
    scene: Scene,
    name: string,
) {
    try {
        // Send a request to the agent server to update the agent positions
        let response = await fetch(agent_server_uri + "update");

        // Check if the response was successful
        if (response.ok) {
            // Retrieve the updated agent positions
            await getAgents(scene, name);
            await getTrafficLights(scene, 'trafficLight');
            // Log a message indicating that the agents have been updated
            //console.log("Updated agents");
            
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}
