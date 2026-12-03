/*
 * Class to read a model stored in Wavefront OBJ format, and its associated MTL file for materials.
 * For every model, there should be an instance of this class.
 *
 * Gilberto Echeverria
 * 2025-07-29
 *
 * Updated: faces with more than 3 vertices are now triangulated (fan method),
 * negative indices are supported, and missing normals / texture coordinates
 * are filled in so that all attribute arrays stay aligned.
 */


'use strict';

// Description of the material properties that can be read from an MTL file
export interface Material {
    Ns?: number;  // Specular coefficient ("Shininess")
    Ka?: number[];  // The ambient a_color
    Ks?: number[];  // The specular a_color
    Kd?: number[];  // The diffuse color
}

// Temporary arrays to store the values in the OBJ file
interface ObjData {
    vertices: number[][];
    normals: number[][];
    textures: number[][];
}

interface AtrributeArray {
    numComponents: number;
    data: number[];
}

// Final structure to be extported, in the format expected by WebGL
export interface ObjArrays {
    a_position: AtrributeArray;
    a_color: AtrributeArray;
    a_normal: AtrributeArray;
    a_texCoord: AtrributeArray;
}

export class ObjLoader {
    private materials: Record<string, Material> = {};
    private materialInUse: Material | undefined = undefined;

    /*
     * Convert an index as written in an OBJ file into an index in our arrays.
     * OBJ indices start at 1 (our lists have a dummy item at 0, so they match).
     * Negative indices are relative to the end of the list read so far.
     */
    private resolveIndex(s: string, list: number[][]): number {
        const i = Number(s);
        return i < 0 ? list.length + i : i;
    }

    /*
     * Extract the elements in a face as encoded in an OBJ file.
     * As faces are read, pass the information into the array that will be used
     * to draw the object in WebGL.
     *
     * Faces with more than 3 vertices (quads, n-gons) are split into triangles
     * using a fan: (0,1,2), (0,2,3), (0,3,4), ...
     *
     * Receives:
     *  - parts: an array of strings found after the 'f' in the OBJ file.
     *  - objData: arrays with the values for vertex positions, vertex normals
     *       and texture coordinates. All previously read from the file.
     *  - arrays: structure that will be filled with the correspoinding data
     *       in the order required.
     */
    parseFace(parts: string[], objData: ObjData, arrays: ObjArrays) {
        // A face in OBJ looks like:  f 2164/65/2164 2172/76/2172 1725/77/1725
        // Each group is vertex/texture/normal. Texture and normal are optional:
        //   f 1 2 3        f 1/1 2/2 3/3        f 1//1 2//2 3//3

        // Split every vertex group into its components, ignoring empty strings
        // (such as the one left by a trailing space or '\r')
        const faceVerts: string[][] = parts
            .slice(1)
            .filter(p => p !== '')
            .map(p => p.split('/'));

        // Not a valid face
        if (faceVerts.length < 3) {
            return;
        }

        // Add one vertex (position, texture, normal, color) to the arrays
        const pushVertex = (vert: string[]) => {
            // First element is the vertex index
            arrays.a_position.data.push(
                ...objData.vertices[this.resolveIndex(vert[0], objData.vertices)]);

            // Second element is the texture index
            if (vert.length > 1 && vert[1] !== '') {
                arrays.a_texCoord.data.push(
                    ...objData.textures[this.resolveIndex(vert[1], objData.textures)].slice(0, 2));
            } else {
                arrays.a_texCoord.data.push(0, 0);
            }

            // Third element is the normal index
            if (vert.length > 2 && vert[2] !== '') {
                arrays.a_normal.data.push(
                    ...objData.normals[this.resolveIndex(vert[2], objData.normals)]);
            } else {
                // Placeholder, replaced by a flat normal at the end of loadObj
                arrays.a_normal.data.push(0, 0, 0);
            }

            // Assign the color for the vertex
            if (this.materialInUse?.Kd) {
                arrays.a_color.data.push(...this.materialInUse.Kd, 1);
            } else {
                // Force a color for each vertex
                arrays.a_color.data.push(0.4, 0.4, 0.4, 1);
            }
        };

        // Fan triangulation
        for (let i = 1; i < faceVerts.length - 1; i++) {
            pushVertex(faceVerts[0]);
            pushVertex(faceVerts[i]);
            pushVertex(faceVerts[i + 1]);
        }
    }

    /*
     * Replace any placeholder (all zero) normals with the flat normal of the
     * triangle they belong to. Needed for models that do not include normals.
     */
    private fillMissingNormals(arrays: ObjArrays): void {
        const p = arrays.a_position.data;
        const n = arrays.a_normal.data;

        // Every triangle uses 9 floats in both arrays
        for (let i = 0; i < p.length; i += 9) {
            if (n[i] === 0 && n[i + 1] === 0 && n[i + 2] === 0) {
                const ux = p[i + 3] - p[i];
                const uy = p[i + 4] - p[i + 1];
                const uz = p[i + 5] - p[i + 2];
                const vx = p[i + 6] - p[i];
                const vy = p[i + 7] - p[i + 1];
                const vz = p[i + 8] - p[i + 2];

                // Cross product u x v
                let nx = uy * vz - uz * vy;
                let ny = uz * vx - ux * vz;
                let nz = ux * vy - uy * vx;

                const len = Math.hypot(nx, ny, nz) || 1;
                nx /= len;
                ny /= len;
                nz /= len;

                for (let k = 0; k < 3; k++) {
                    n[i + k * 3]     = nx;
                    n[i + k * 3 + 1] = ny;
                    n[i + k * 3 + 2] = nz;
                }
            }
        }
    }

    /*
     * Read the contents of an OBJ file received as a string.
     * Return an object called arrays, with the arrays necessary to build a
     * Vertex Array Object (VAO) for WebGL.
     */
    loadObj(objString: string): ObjArrays {

        // Initialize a dummy item in the lists as index 0
        // This will make it easier to handle indices starting at 1 as used by OBJ
        const objData: ObjData = {
            vertices: [ [0, 0, 0] ],
            normals: [ [0, 0, 0] ],
            textures: [ [0, 0, 0] ],
        };

        // The array with the attributes that will be passed to WebGL
        const arrays: ObjArrays = {
            a_position: { numComponents: 3, data: [ ] },
            a_color:    { numComponents: 4, data: [ ] },
            a_normal:   { numComponents: 3, data: [ ] },
            a_texCoord: { numComponents: 2, data: [ ] }
        };

        let partInfo: number[];
        const lines = objString.split('\n');
        lines.forEach(line => {
            const parts = line.trim().split(/\s+/);
            switch (parts[0]) {
                case 'v':
                    // Ignore the first part (the keyword),
                    // remove any empty elements and convert them into a number
                    partInfo = parts.slice(1).filter(v => v != '').map(Number);
                    objData.vertices.push(partInfo);
                    break;
                case 'vn':
                    partInfo = parts.slice(1).filter(vn => vn != '').map(Number);
                    objData.normals.push(partInfo);
                    break;
                case 'vt':
                    partInfo = parts.slice(1).filter(vt => vt != '').map(Number);
                    objData.textures.push(partInfo);
                    break;
                case 'f':
                    this.parseFace(parts, objData, arrays);
                    break;
                case 'usemtl':
                    // Check that the material is defined in the MTL file
                    if (Object.prototype.hasOwnProperty.call(this.materials, parts[1])) {
                        // Set the active material to asign it to any face read afterwards
                        this.materialInUse = this.materials[parts[1]];
                    }
                    break;
            }
        });

        // Generate flat normals for any triangle that came without them
        this.fillMissingNormals(arrays);

        //console.log("ATTRIBUTES:")
        //console.log(arrays);

        return arrays;
    }

    /*
     * Read the contents of an MTL file received as a string
     * Return an object containing all the materials described inside,
     * with their illumination attributes.
     */
    loadMtl(mtlString: string): void {
        let currentMtl: Material = {};

        const lines = mtlString.split('\n');
        lines.forEach(line => {
            const parts = line.trim().split(/\s+/);
            switch (parts[0]) {
                case 'newmtl':
                    // Add a new entry into the object
                    this.materials[parts[1]] = {};
                    currentMtl = this.materials[parts[1]];
                    break;
                case 'Ns':  // Specular coefficient ("Shininess")
                    currentMtl.Ns = Number(parts[1]);
                    break;
                case 'Kd':  // The diffuse color
                    currentMtl.Kd = parts.slice(1).filter(v => v != '').map(Number);
                    break;
                case 'Ka':  // The ambient color
                    currentMtl.Ka = parts.slice(1).filter(v => v != '').map(Number);
                    break;
                case 'Ks':  // The specular color
                    currentMtl.Ks = parts.slice(1).filter(v => v != '').map(Number);
                    break;
            }
        });
    }
}