import { Vector3, Quaternion, Matrix4 } from 'three'

export default function matrixUtils() {

    // converts input array into a matrix and then transposes it in order to sort
    // in in column-major order (needed by Matrix4)
    const arrayToMatrix = (a) => {

        const mx = a.reduce((rows, key, index) => (
            index % 4 == 0 ? 
            rows.push([key]) : 
            rows[rows.length-1].push(key)) && rows, []
        );
        
        const transpose = matrix => matrix[0].map((col, i) => matrix.map(row => row[i]));

        return [].concat(...transpose(mx))

    }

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
            const a = arrayToMatrix(matrix.elements)
            m.set(...a)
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