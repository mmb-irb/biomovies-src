import * as THREE from 'three'

export default function matrixUtils() {

    // decompose matrix4 orientation element in translation, rotation and orientation
    const decomposeMatrix4 = (matrix) => {

        var translation = new THREE.Vector3()
        var rotation = new THREE.Quaternion()
        var scale = new THREE.Vector3()
        matrix.decompose(translation, rotation, scale);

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

        const matrix = new THREE.Matrix4();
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