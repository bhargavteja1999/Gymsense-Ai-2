import * as tf from '@tensorflow/tfjs'
import * as poseDetection from '@tensorflow-models/pose-detection'

export type PoseModel = 'lightning' | 'thunder'

/**
 * Poses scoring below this are dropped by the detector. MoveNet's default (0.25) breaks horizontal
 * bodies: when a pose is dropped the detector also forgets its crop and goes back to a square in the
 * middle of the frame, which cuts off the head and feet of someone lying across it, so the next pose
 * scores low again and the detector never finds them. A lower floor keeps the pose, and from it the
 * detector crops around the whole body. The engine still checks each landmark's own confidence.
 */
export const MIN_POSE_SCORE = 0.1

/**
 * Lightning is fast and fine for upright exercises. Thunder reads a larger input (256 px, not 192),
 * which push-ups need: a body lying across a wide frame leaves arms and legs only a few pixels thick.
 */
export async function createPoseDetector(model: PoseModel = 'lightning') {
  await tf.ready()
  return poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, {
    modelType:
      model === 'thunder'
        ? poseDetection.movenet.modelType.SINGLEPOSE_THUNDER
        : poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
    minPoseScore: MIN_POSE_SCORE,
  })
}

export function modelFor(exercise: string): PoseModel {
  return exercise === 'pushup' ? 'thunder' : 'lightning'
}
