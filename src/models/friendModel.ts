import { Schema, model, type Types } from "mongoose";

// one way: owner asked friend. both ways = friends
export interface IDatabaseFriendship {
    owner: Types.ObjectId;
    friend: Types.ObjectId;
}

const friendshipSchema = new Schema<IDatabaseFriendship>({
    owner: { type: Schema.Types.ObjectId, required: true, index: true },
    friend: { type: Schema.Types.ObjectId, required: true, index: true }
});
friendshipSchema.index({ owner: 1, friend: 1 }, { unique: true });

export const Friendship = model<IDatabaseFriendship>("Friendship", friendshipSchema);
