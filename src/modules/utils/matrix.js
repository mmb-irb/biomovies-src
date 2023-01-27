import { Vector3, Quaternion, Matrix4 } from 'three'

export default function matrixUtils() {

    // decompose matrix4 orientation element in translation, rotation and orientation
    const decomposeMatrix4 = (matrix) => {

        var translation = new Vector3()
        var rotation = new Quaternion()
        var scale = new Vector3()
        
        // try / catch, becasue when I call this function from a saved file, the orientation is not a Matrix4 but an object,
        // so it must be transformed into Matrix4
        try {
            matrix.decompose(translation, rotation, scale);
        } catch {
            const m = new Matrix4();
            //m.set(...matrix.elements)
            /*m.set(92.39342785427631, 0, 0, 0,   0, 92.39342785427631, 0, 0,   0, 0, 92.39342785427631, 0,   -29.48099946975708, -25.36900043487549, -0.4109992980957031, 1)*/
            // ***************
            // TODO: ORDER matrix.elements BY COLUMNS INSTEAD OF ROWS, SO EVERY SET OF 4 IN THE ARRAY IS A COLUMN!!!!
            // ***************
            m.set(92.39342785427631, 0, 0, -29.48099946975708,
                    0, 92.39342785427631, 0, -25.36900043487549,
                    0, 0, 92.39342785427631, -0.4109992980957031,
                    0, 0, 0, 1)
            console.log(matrix.elements)
            console.log(m)
            m.decompose(translation, rotation, scale);
        }

        return { 
            translation: translation,
            rotation: rotation,
            scale: scale
        }

    }

    const getVector3Position = (v1, v2, alpha) => {
        const v = v1.lerp(v2, alpha)
        return v
    }

    const getQuaternionPosition = (q1, q2, alpha) => {
        const q = q1.slerp(q2, alpha)
        return q
    }

    const composeMatrix4 = (translation, rotation, scale) => {

        const matrix = new Matrix4();
        matrix.compose(translation, rotation, scale);

        return matrix

    }

    return {
        decomposeMatrix4,
        getVector3Position,
        getQuaternionPosition,
        composeMatrix4
    }

}