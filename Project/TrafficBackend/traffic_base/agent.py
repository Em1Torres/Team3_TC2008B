from mesa.discrete_space import CellAgent, FixedAgent

class Car(CellAgent):
    """
    Agent that moves randomly.
    """
    def __init__(self, model, cell):
        """
        Creates a new random agent.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        self.steps_taken = 0
        self.direction = None

    def move(self):
        def can_enter(cell):
            has_road = any(isinstance(a, Road) for a in cell.agents)
            has_car = any(isinstance(a, Car) for a in cell.agents)

            light = next((a for a in cell.agents if isinstance(a, Traffic_Light)), None)
            red_light = light is not None and not light.state

            return (has_road or light is not None) and not has_car and not red_light

        options = self.cell.neighborhood.select(can_enter)
        car_x, car_y = self.cell.coordinate

        valid_moves = []

        for cell in options:
            road_x, road_y = cell.coordinate
            direction_x = road_x - car_x
            direction_y = road_y - car_y

            if abs(direction_x) + abs(direction_y) != 1:
                continue

            if direction_x == 1:
                direction = "Right"
            elif direction_x == -1:
                direction = "Left"
            elif direction_y == 1:
                direction = "Up"
            else:
                direction = "Down"

            # Road may be missing if the cell is only a traffic light
            road = next((a for a in cell.agents if isinstance(a, Road)), None)

            if road is None or validMovement(direction, road.direction):
                valid_moves.append((cell, direction))

        if valid_moves:
            cell, direction = self.random.choice(valid_moves)
            self.cell = cell
            self.direction = direction
            self.steps_taken += 1
            
    def step(self):
        """ 
        Determines the new direction it will take, and then moves
        """
        self.move()

class Traffic_Light(FixedAgent):
    """
    Traffic light. Where the traffic lights are in the grid.
    """
    def __init__(self, model, cell, state = False, timeToChange = 10):
        """
        Creates a new Traffic light.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
            state: Whether the traffic light is green or red
            timeToChange: After how many step should the traffic light change color 
        """
        super().__init__(model)
        self.cell = cell
        self.state = state
        self.timeToChange = timeToChange

    def step(self):
        """ 
        To change the state (green or red) of the traffic light in case you consider the time to change of each traffic light.
        """
        if self.model.steps % self.timeToChange == 0:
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
        