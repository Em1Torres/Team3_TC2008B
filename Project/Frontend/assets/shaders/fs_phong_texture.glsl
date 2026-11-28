#version 300 es
precision highp float;

in vec3 v_normalVector;
in vec3 v_surfToLight;
in vec3 v_surfToView;
in vec3 v_worldPos;
in vec4 v_color;
in vec2 v_texCoord;

out vec4 outColor;

uniform vec4 u_specularColor;
uniform float u_shininess;

uniform vec4 u_ambientLight;
uniform vec4 u_diffuseLight;
uniform vec4 u_specularLight;

uniform sampler2D u_texture;
uniform float u_useTexture;   // 1.0 = texture, 0.0 = vertex (MTL) color
uniform vec4  u_tint;         // per-object color
uniform float u_tintAmount;   // 0.0 = no tint

void main() {
    // Base color of the surface: texture or MTL color, optionally tinted
    vec3 base = mix(v_color.rgb, texture(u_texture, v_texCoord).rgb, u_useTexture);
    base = mix(base, u_tint.rgb, u_tintAmount);

    // Use the model's normals, or derive them if the OBJ has none
    vec3 Nnormal = length(v_normalVector) > 0.001
        ? normalize(v_normalVector)
        : normalize(cross(dFdx(v_worldPos), dFdy(v_worldPos)));
    vec3 Nstol = normalize(v_surfToLight);
    vec3 Nstov = normalize(v_surfToView);

    vec4 ambient = vec4(base, 1.0) * u_ambientLight;

    float diffuseFactor = max(dot(Nnormal, Nstol), 0.0);
    vec4 diffuse = vec4(base, 1.0) * u_diffuseLight * diffuseFactor;

    vec3 reflection = 2.0 * dot(Nnormal, Nstol) * Nnormal - Nstol;
    float specularFactor = pow(max(dot(reflection, Nstov), 0.0), u_shininess);
    vec4 specular = specularFactor * u_specularColor * u_specularLight;

    outColor = vec4((ambient + diffuse + specular).rgb, 1.0);
}