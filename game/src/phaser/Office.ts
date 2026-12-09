/**
 * The Halcyon SOC office. Map loading and character animation are adapted from
 * SkyOffice (https://github.com/kevinshen56714/SkyOffice, MIT License), art by LimeZu.
 */
import Phaser from 'phaser'
import { bus, inputLock } from '../bus'
import { NPCS, type NpcId } from '../content'

export const SPRITES = ['adam', 'ash', 'lucy', 'nancy'] as const

export class Boot extends Phaser.Scene {
  constructor() {
    super('boot')
  }

  preload() {
    this.load.tilemapTiledJSON('tilemap', 'assets/map/map.json')
    this.load.spritesheet('tiles_wall', 'assets/map/FloorAndGround.png', { frameWidth: 32, frameHeight: 32 })
    this.load.spritesheet('chairs', 'assets/items/chair.png', { frameWidth: 32, frameHeight: 64 })
    this.load.spritesheet('computers', 'assets/items/computer.png', { frameWidth: 96, frameHeight: 64 })
    this.load.spritesheet('whiteboards', 'assets/items/whiteboard.png', { frameWidth: 64, frameHeight: 64 })
    this.load.spritesheet('vendingmachines', 'assets/items/vendingmachine.png', { frameWidth: 48, frameHeight: 72 })
    this.load.spritesheet('office', 'assets/tileset/Modern_Office_Black_Shadow.png', { frameWidth: 32, frameHeight: 32 })
    this.load.spritesheet('basement', 'assets/tileset/Basement.png', { frameWidth: 32, frameHeight: 32 })
    this.load.spritesheet('generic', 'assets/tileset/Generic.png', { frameWidth: 32, frameHeight: 32 })
    for (const s of SPRITES) this.load.spritesheet(s, `assets/character/${s}.png`, { frameWidth: 32, frameHeight: 48 })
  }

  create() {
    createAnims(this.anims)
    this.scene.start('office', this.registry.get('player'))
  }
}

function createAnims(anims: Phaser.Animations.AnimationManager) {
  const rate = 15
  for (const s of SPRITES) {
    const dirs = ['right', 'up', 'left', 'down'] as const
    dirs.forEach((d, i) => {
      anims.create({ key: `${s}_idle_${d}`, frames: anims.generateFrameNumbers(s, { start: i * 6, end: i * 6 + 5 }), repeat: -1, frameRate: rate * 0.6 })
      anims.create({ key: `${s}_run_${d}`, frames: anims.generateFrameNumbers(s, { start: 24 + i * 6, end: 24 + i * 6 + 5 }), repeat: -1, frameRate: rate })
    })
  }
}

interface Interactable {
  x: number
  y: number
  kind: 'computer' | 'whiteboard' | 'coffee' | 'npc'
  npc?: NpcId
}

export class Office extends Phaser.Scene {
  private map!: Phaser.Tilemaps.Tilemap
  private player!: Phaser.Physics.Arcade.Sprite
  private nameTag!: Phaser.GameObjects.Text
  private keys!: Record<string, Phaser.Input.Keyboard.Key>
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys
  private interactables: Interactable[] = []
  private current: Interactable | null = null
  private markers = new Map<NpcId, Phaser.GameObjects.Text>()
  private sprite = 'adam'

  constructor() {
    super('office')
  }

  create(data: { sprite?: string; name?: string }) {
    this.sprite = data?.sprite ?? 'adam'
    this.map = this.make.tilemap({ key: 'tilemap' })
    const floor = this.map.addTilesetImage('FloorAndGround', 'tiles_wall')!
    const ground = this.map.createLayer('Ground', floor)!
    ground.setCollisionByProperty({ collides: true })

    // player
    this.player = this.physics.add.sprite(820, 470, this.sprite).setDepth(500)
    this.player.body!.setSize(this.player.width * 0.5, this.player.height * 0.2).setOffset(this.player.width * 0.25, this.player.height * 0.8)
    this.player.anims.play(`${this.sprite}_idle_down`)
    this.nameTag = this.add
      .text(0, 0, data?.name ?? 'You', { fontFamily: 'monospace', fontSize: '11px', color: '#e2e8f0', backgroundColor: '#0b1220cc', padding: { x: 3, y: 1 } })
      .setOrigin(0.5)
      .setDepth(10000)

    // decorative + collidable layers from the Tiled map
    this.addGroup('Wall', 'tiles_wall', 'FloorAndGround', false)
    this.addGroup('Objects', 'office', 'Modern_Office_Black_Shadow', false)
    this.addGroup('ObjectsOnCollide', 'office', 'Modern_Office_Black_Shadow', true)
    this.addGroup('GenericObjects', 'generic', 'Generic', false)
    this.addGroup('GenericObjectsOnCollide', 'generic', 'Generic', true)
    this.addGroup('Basement', 'basement', 'Basement', true)
    this.addGroup('Chair', 'chairs', 'chair', false)
    const computers = this.addGroup('Computer', 'computers', 'computer', false)
    const boards = this.addGroup('Whiteboard', 'whiteboards', 'whiteboard', false)
    const vending = this.addGroup('VendingMachine', 'vendingmachines', 'vendingmachine', true)
    computers.getChildren().forEach((c: any) => this.interactables.push({ x: c.x, y: c.y + 10, kind: 'computer' }))
    boards.getChildren().forEach((b: any) => this.interactables.push({ x: b.x, y: b.y + 20, kind: 'whiteboard' }))
    vending.getChildren().forEach((v: any) => this.interactables.push({ x: v.x, y: v.y + 30, kind: 'coffee' }))
    computers.getChildren().forEach((c: any) => c.setDepth(c.y + c.height * 0.27))

    // NPCs
    for (const [id, n] of Object.entries(NPCS) as [NpcId, (typeof NPCS)[NpcId]][]) {
      const npc = this.physics.add.staticSprite(n.x, n.y, n.sprite).setDepth(n.y)
      npc.anims.play(`${n.sprite}_idle_down`)
      ;(npc.body as Phaser.Physics.Arcade.StaticBody).setSize(16, 10).setOffset(8, 38)
      this.physics.add.collider(this.player, npc)
      this.add
        .text(n.x, n.y - 34, n.name.split(' ')[0], { fontFamily: 'monospace', fontSize: '10px', color: '#fde68a', backgroundColor: '#0b1220cc', padding: { x: 3, y: 1 } })
        .setOrigin(0.5)
        .setDepth(10000)
      const marker = this.add.text(n.x, n.y - 52, '!', { fontFamily: 'monospace', fontSize: '16px', color: '#f97316', fontStyle: 'bold' }).setOrigin(0.5).setDepth(10001).setVisible(false)
      this.tweens.add({ targets: marker, y: n.y - 56, yoyo: true, repeat: -1, duration: 500 })
      this.markers.set(id, marker)
      this.interactables.push({ x: n.x, y: n.y, kind: 'npc', npc: id })
    }

    this.physics.add.collider(this.player, ground)

    this.cameras.main.setZoom(1.5)
    this.cameras.main.startFollow(this.player, true, 0.15, 0.15)
    this.cameras.main.setBackgroundColor('#0b1220')

    const kb = this.input.keyboard!
    kb.disableGlobalCapture()
    this.cursors = kb.createCursorKeys()
    this.keys = kb.addKeys('W,A,S,D,E', false) as Record<string, Phaser.Input.Keyboard.Key>
    kb.on('keydown-E', () => this.interact())

    this.game.events.on('npc-markers', (pending: NpcId[]) => {
      this.markers.forEach((m, id) => m.setVisible(pending.includes(id)))
    })
    this.game.events.emit('office-ready')
  }

  private addGroup(layer: string, key: string, tileset: string, collide: boolean) {
    const group = this.physics.add.staticGroup()
    const objLayer = this.map.getObjectLayer(layer)
    const firstgid = this.map.getTileset(tileset)!.firstgid
    objLayer?.objects.forEach((o) => {
      const x = o.x! + o.width! * 0.5
      const y = o.y! - o.height! * 0.5
      group.get(x, y, key, o.gid! - firstgid).setDepth(y)
    })
    if (collide) this.physics.add.collider(this.player, group)
    return group
  }

  private interact() {
    if (inputLock.locked || !this.current) return
    const it = this.current
    if (it.kind === 'computer') bus.emit({ type: 'open-console', tab: 'queue' })
    else if (it.kind === 'whiteboard') bus.emit({ type: 'open-console', tab: 'career' })
    else if (it.kind === 'coffee') bus.emit({ type: 'coffee' })
    else if (it.kind === 'npc' && it.npc) bus.emit({ type: 'talk', npc: it.npc })
  }

  update() {
    const body = this.player.body as Phaser.Physics.Arcade.Body
    const speed = 200
    let vx = 0
    let vy = 0
    if (!inputLock.locked) {
      if (this.cursors.left.isDown || this.keys.A.isDown) vx -= speed
      if (this.cursors.right.isDown || this.keys.D.isDown) vx += speed
      if (this.cursors.up.isDown || this.keys.W.isDown) vy -= speed
      if (this.cursors.down.isDown || this.keys.S.isDown) vy += speed
    }
    body.setVelocity(vx, vy)
    if (vx || vy) body.velocity.setLength(speed)
    const s = this.sprite
    if (vx > 0) this.player.anims.play(`${s}_run_right`, true)
    else if (vx < 0) this.player.anims.play(`${s}_run_left`, true)
    else if (vy > 0) this.player.anims.play(`${s}_run_down`, true)
    else if (vy < 0) this.player.anims.play(`${s}_run_up`, true)
    else {
      const k = this.player.anims.currentAnim?.key ?? `${s}_idle_down`
      this.player.anims.play(k.replace('_run_', '_idle_'), true)
    }
    this.player.setDepth(this.player.y)
    this.nameTag.setPosition(this.player.x, this.player.y - 32)

    // nearest interactable
    let best: Interactable | null = null
    let bestD = 60
    for (const it of this.interactables) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, it.x, it.y)
      if (d < bestD) {
        best = it
        bestD = d
      }
    }
    if (best !== this.current) {
      this.current = best
      const text = !best
        ? null
        : best.kind === 'computer'
          ? 'E · Open analyst console'
          : best.kind === 'whiteboard'
            ? 'E · Career board'
            : best.kind === 'coffee'
              ? 'E · Coffee break'
              : `E · Talk to ${NPCS[best.npc!].name}`
      bus.emit({ type: 'prompt', text })
    }
  }
}

export function startGame(parent: string, player: { sprite: string; name: string }) {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#0b1220',
    pixelArt: true,
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, debug: false } },
    scene: [Boot, Office],
  })
  game.registry.set('player', player)
  return game
}
