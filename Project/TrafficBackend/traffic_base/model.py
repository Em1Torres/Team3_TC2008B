import numpy as np
from mesa import Model
from mesa.discrete_space import OrthogonalMooreGrid
from .agent import *
import json
import requests

number_steps = 1
green_time = 10

#Claude helped with this in order to make it so that the lights are pointing 
#the right way.
def light_road_direction(lines, r, c, vertical):
    """Infer the road direction under a traffic light from its neighbours in the map."""
    wanted = "^v" if vertical else "<>"
    names = {"^": "Up", "v": "Down", "<": "Left", ">": "Right"}
    offsets = [(-1, 0), (1, 0)] if vertical else [(0, -1), (0, 1)]
    for dr, dc in offsets:
        rr, cc = r + dr, c + dc
        if 0 <= rr < len(lines) and 0 <= cc < len(lines[rr].strip()):
            ch = lines[rr].strip()[cc]
            if ch in wanted:
                return names[ch]
    raise ValueError(f"No road neighbour for light at row {r}, col {c}")

class CityModel(Model):
    """
    Creates a model based on a city map.

    Args:
        N: Number of agents in the simulation
        seed: Random seed for the model
    """

    def __init__(self, N, seed=42):

        super().__init__(seed=seed)

        # Load the map dictionary. The dictionary maps the characters in the map file to the corresponding agent.
        dataDictionary = json.load(open("city_files/mapDictionary.json"))

        self.cars_generated = 0      
        self.cars_arrived = 0        
        self.idle_steps = 0           
        self.max_idle_steps = 20

        self.num_agents = N
        print(f"Model parameters: {self.num_agents}")
        self.spawn_points = []
        self.traffic_lights = []

        # Load the map file. The map file is a text file where each character represents an agent.
        with open("city_files/2026_base.txt") as baseFile:
            lines = baseFile.readlines()
            self.width = len(lines[0].strip())
            self.height = len(lines)

            self.spawn_points = [
                (0, 0),                              
                (self.width - 1, 0),                 
                (0, self.height - 1),                
                (self.width - 1, self.height - 1),   
            ]
            self.grid = OrthogonalMooreGrid(
                [self.width, self.height], capacity=100, torus=False
            )

            # Goes through each character in the map file and creates the corresponding agent.
            for r, row in enumerate(lines):
                for c, col in enumerate(row.strip()):

                    cell = self.grid[(c, self.height - r - 1)]

                    if col in ["v", "^", ">", "<"]:
                        agent = Road(self, cell, dataDictionary[col])

                    elif col in ["S", "s"]:
                        vertical = col == "S" 
                        agent = Traffic_Light(
                            self,
                            cell,
                            False if col == "S" else True,
                            'vertical' if col == "S" else 'horizontal'
                        )
                        self.traffic_lights.append(agent)
                        Road(self, cell, light_road_direction(lines, r, c, vertical))
                        #claude helped with this in order to make it so that the lights are pointing the right way.

                    elif col == "#":
                        agent = Obstacle(self, cell)

                    elif col == "D":
                        agent = Destination(self, cell)

        self.destinations = [
            agent for agent in self.agents if isinstance(agent, Destination)
        ]
        
        for _ in range(self.num_agents):
            pos = self.random.choice(self.spawn_points)
            destination = self.random.choice(self.destinations)
            Car(self, self.grid[pos], destination)

    def cars_on_screen(self):
        return sum(1 for a in self.agents if isinstance(a, Car))

    def spawn_car(self):
        for spawn_point in self.spawn_points:
            cell = self.grid[spawn_point]
            if any(isinstance(a, Car) for a in cell.agents):
                continue
            destination = self.random.choice(self.destinations)
            Car(self, cell, destination)
        
        
    def step(self):
        #Advance the model by one step.

        if self.steps % green_time == 0:
            for light in self.traffic_lights:
                light.step()

        if self.steps > 0 and self.steps % number_steps == 0:
            self.spawn_car()

        arrived_before = self.cars_arrived
        cars = self.agents_by_type.get(Car)
        if cars:
            cars.shuffle_do("step")

        #Claude helped here to add a more precise end to the simulation.
        cars = [a for a in self.agents if isinstance(a, Car)]
        progress = self.cars_arrived > arrived_before or any(c.moved for c in cars)

        if cars and not progress:
            self.idle_steps += 1
        else:
            self.idle_steps = 0

        if self.idle_steps >= self.max_idle_steps:
            print(f"Simulation stopped: no movement for {self.idle_steps} steps.")
            self.running = False

        # url = "http://localhost:5000/api/"
        # endpoint = "attempt"

        # data = {
        #     "year" : 2026,
        #     "classroom" : 321,
        #     "name" : "Team 3",
        #     "current_cars": self.cars_on_screen(),
        #     "total_arrived": self.cars_arrived,
        #     "total_spawned": self.cars_generated,
        # }

        # headers = {
        #     "Content-Type": "application/json"
        # }

        # response = requests.post(url+endpoint, data=json.dumps(data), headers=headers)

        # print("Request " + "successful" if response.status_code == 200 else "failed", "Status code:", response.status_code)
        # print("Response:", response.json())
