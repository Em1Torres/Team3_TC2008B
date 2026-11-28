#version 300 es
in vec4 a_position;
in vec3 a_normal;
in vec4 a_color;
in vec2 a_texCoord;

uniform mat4 u_worldViewProjection;
uniform mat4 u_world;
uniform mat4 u_worldInverseTransform;

uniform vec3 u_lightWorldPosition;
uniform vec3 u_viewWorldPosition;

out vec3 v_normalVector;
out vec3 v_surfToLight;
out vec3 v_surfToView;
out vec3 v_worldPos;
out vec4 v_color;
out vec2 v_texCoord;

void main() {
    v_normalVector = (u_worldInverseTransform * vec4(a_normal, 0)).xyz;
    vec3 transformedPos = (u_world * a_position).xyz;
    v_worldPos = transformedPos;
    v_surfToLight = u_lightWorldPosition - transformedPos;
    v_surfToView = u_viewWorldPosition - transformedPos;
    v_color = a_color;
    v_texCoord = a_texCoord;
    gl_Position = u_worldViewProjection * a_position;
}