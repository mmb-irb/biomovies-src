import { Vector3 } from 'three'

export default function vector3Utils() {

    const calculateDistance = function (atom1, atom2) {
        const outer = new Vector3(atom1.x, atom1.y, atom1.z)
        const inner = new Vector3(atom2.x, atom2.y, atom2.z)
        return parseFloat(outer.distanceTo(inner).toFixed(2))
    }

    const calculateAngle = function (atom1, atom2, atom3) {
        const v1 = new Vector3(atom1.x - atom2.x, atom1.y - atom2.y, atom1.z - atom2.z)
        const v2 = new Vector3(atom3.x - atom2.x, atom3.y - atom2.y, atom3.z - atom2.z)

        const r = v1.angleTo(v2)
        const d = (r*180) / Math.PI

        return parseFloat(d.toFixed(1))
    }

    const arrayToVector3 = function (array) {
        return new Vector3(array[0], array[1], array[2])
    }

    return {
        calculateDistance,
        calculateAngle,
        arrayToVector3
    }

}