from mesa.discrete_space import CellAgent, FixedAgent
import heapq # Basically a Priority Queue

class Car(CellAgent):

    def __init__(self, model, cell, destination):
        super().__init__(model)
        self.cell = cell
        self.steps_taken = 0
        self.direction = None
        self.destination = destination
        self.path = []
        self.moved = False
        self.model.cars_generated += 1

    def manhattan(self, a_coord, b_coord):
        return abs(a_coord[0] - b_coord[0]) + abs(a_coord[1] - b_coord[1])

    def get_direction(self, destination_coordinates, original_coordinates):
        dx = original_coordinates[0] - destination_coordinates[0]
        dy = original_coordinates[1] - destination_coordinates[1]

        if abs(dx) + abs(dy) != 1:
            return None
        if dx == 1:
            return "Right"
        if dx == -1:
            return "Left"
        if dy == 1:
            return "Up"
        if dy == -1:
            return "Down"
        return None

    def get_neighbors(self, cell, ignore_cars=False):
        # Returns a list of (neighbor_cell, direction, cost) for each valid neighbor of the given cell.
        destination_coordinates = cell.coordinate
        # Road under the cell where the car is
        current_road = next((a for a in cell.agents if isinstance(a, Road)), None)

        for neighbor in cell.neighborhood:
            original_coordinates = neighbor.coordinate
            direction = self.get_direction(destination_coordinates, original_coordinates)
            if direction is None:
                continue

            if any(isinstance(a, Obstacle) for a in neighbor.agents):
                continue

            has_road = any(isinstance(a, Road) for a in neighbor.agents)
            has_dest = any(isinstance(a, Destination) for a in neighbor.agents)
            light = next(
                (a for a in neighbor.agents if isinstance(a, Traffic_Light)), None
            )

            if not (has_road or has_dest or light is not None):
                continue

            # Can't enter a cell against its direction
            road = next((a for a in neighbor.agents if isinstance(a, Road)), None)
            if road is not None and not validMovement(direction, road.direction):
                continue

            if current_road is not None and not validMovement(direction, current_road.direction):
                continue

            cost = 1.0
            if light is not None and not light.state:
                cost += 4.0
            if not ignore_cars and any(isinstance(a, Car) for a in neighbor.agents):
                cost += 3.0

            #Claude proposed using yield here
            yield neighbor, direction, cost

    def astar(self, start_cell, goal_cell):
        if start_cell == goal_cell:
            return []

        goal_coord = goal_cell.coordinate
        start_coord = start_cell.coordinate

        #Sent Claude my C++ code and asked for a library that acts the same way
        # as a priority queue, and he suggested heapq.
        open_heap = []
        counter = 0
        #Priority is determined by f_score, which is g_score + heuristic (Manhattan distance)
        heapq.heappush(
            open_heap, (self.manhattan(start_coord, goal_coord), counter, start_cell)
        )

        came_from = {}
        g_score = {start_coord: 0.0}
        cell_by_coord = {start_coord: start_cell}

        while open_heap:
            #Ignore the first two values in the tuple, we only care about the cell
            _, _, current = heapq.heappop(open_heap)
            current_coord = current.coordinate

            if current_coord == goal_coord:
                # Reconstruct path of (cell, direction)
                steps = []
                trace_coord = current_coord
                while trace_coord in came_from:
                    prev_coord, direction = came_from[trace_coord]
                    steps.append((cell_by_coord[trace_coord], direction))
                    trace_coord = prev_coord
                steps.reverse()
                return steps

            for next_cell, direction, move_cost in self.get_neighbors(current):
                next_coord = next_cell.coordinate
                tentative_g = g_score[current_coord] + move_cost

                if tentative_g < g_score.get(next_coord, float("inf")):
                    came_from[next_coord] = (current_coord, direction)
                    g_score[next_coord] = tentative_g
                    cell_by_coord[next_coord] = next_cell
                    f_score = tentative_g + self.manhattan(next_coord, goal_coord)
                    counter += 1
                    heapq.heappush(open_heap, (f_score, counter, next_cell))

        return []

    def can_step(self, cell):
        has_car = any(isinstance(a, Car) for a in cell.agents)
        light = next((a for a in cell.agents if isinstance(a, Traffic_Light)), None)
        red_light = light is not None and not light.state
        return not has_car and not red_light

    def reached_destination(self):
        return (
            self.destination is not None
            and self.cell is not None
            and self.cell == self.destination.cell
        )

    def destroy(self):
        self.model.cars_arrived += 1
        self.cell = None
        self.remove()

    def move(self):
        if self.reached_destination():
            self.destroy()
            return
        
        if self.destination is None or self.cell == self.destination.cell:
            return

        self.path = self.astar(self.cell, self.destination.cell)
        if not self.path:
            return

        next_cell, direction = self.path[0]
        if self.can_step(next_cell):
            self.cell = next_cell
            self.direction = direction
            self.steps_taken += 1
            self.path.pop(0)
            self.moved = True

    def step(self):
        self.moved = False  
        self.move()


class Traffic_Light(FixedAgent):
    def __init__(self, model, cell, state=False, direction="horizontal"):
        super().__init__(model)
        self.cell = cell
        self.state = state
        self.direction = direction

    def step(self):
        self.state = not self.state

class Destination(FixedAgent):
    """
    Destination agent. Where each car should go.
    """
    def __init__(self, model, cell):
        """
        Creates a new destination agent
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

    def step(self):
        pass

class Obstacle(FixedAgent):
    """
    Obstacle agent. Just to add obstacles to the grid.
    """
    def __init__(self, model, cell):
        """
        Creates a new obstacle.
        
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

    def step(self):
        pass

class Road(FixedAgent):
    """
    Road agent. Determines where the cars can move, and in which direction.
    """
    def __init__(self, model, cell, direction= "Left"):
        """
        Creates a new road.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        self.direction = direction

    def step(self):
        pass

    def get_direction(self):
        return self.direction

def validMovement(car_direction, road_direction):
    if car_direction == "Up" and road_direction == "Down":
        return False
    if car_direction =="Right" and road_direction == "Left":
        return False
    if car_direction == "Down" and road_direction == "Up":
        return False
    if car_direction =="Left" and road_direction == "Right":
        return False
    return True
        