// The editor's command on the movie's scene (commands/definitions.js): setScene, the background colour, the camera's
// projection and ambient occlusion, through the same function as the tools strip (structure/scene.js changeScene). In
// the command's undo step (commands/runner.js).
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import { changeScene } from '@/modules/structure/scene'
import { CommandError, requireProject, prepareEdit } from '@/modules/commands/context'

const settingsApi = structureSettings()
const { pushToHistory } = structureHistory()

const GIVEN = ['background', 'camera', 'ambientOcclusion']

export const SCENE_HANDLERS = {

    setScene: async (input) => {
        requireProject()
        if(!GIVEN.some(key => input[key] !== undefined)) {
            throw new CommandError(`Nothing to change: give at least one of ${GIVEN.join(', ')}.`)
        }
        await prepareEdit()
        await changeScene({
            background: input.background === undefined ? undefined : input.background.toLowerCase(),
            camera: input.camera,
            ambientOcclusion: input.ambientOcclusion
        })
        settingsApi.setSaved(false)
        pushToHistory('settings', { item_type: 'scene', action: 'modify' })
        // as describeTimeline gives it
        return {
            scene: {
                background: `#${settingsApi.getProperty('bgColor')}`,
                camera: settingsApi.getProperty('cameraType') || 'perspective',
                ambientOcclusion: settingsApi.getProperty('ambientOcclusion') !== false
            }
        }
    }

}
